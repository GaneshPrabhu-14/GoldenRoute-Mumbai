import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import (
    GradientBoostingClassifier,
    HistGradientBoostingClassifier,
    RandomForestClassifier,
)
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler


ML_ROOT = Path(__file__).resolve().parents[1]
RANDOM_SEED = 42


def build_pipeline(model, categorical_columns, numerical_columns):
    categorical = Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("onehot", OneHotEncoder(handle_unknown="ignore")),
    ])
    numerical = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scale", StandardScaler()),
    ])
    preprocessor = ColumnTransformer([
        ("categorical", categorical, categorical_columns),
        ("numerical", numerical, numerical_columns),
    ])
    return Pipeline([
        ("preprocessor", preprocessor),
        ("model", model),
    ])


def evaluate_predictions(y_true, probabilities, threshold=0.5):
    predictions = (probabilities >= threshold).astype(int)
    metrics = {
        "accuracy": float(accuracy_score(y_true, predictions)),
        "precision": float(precision_score(y_true, predictions, zero_division=0)),
        "recall": float(recall_score(y_true, predictions, zero_division=0)),
        "f1": float(f1_score(y_true, predictions, zero_division=0)),
    }
    if len(np.unique(y_true)) > 1:
        metrics["roc_auc"] = float(roc_auc_score(y_true, probabilities))
        metrics["pr_auc"] = float(average_precision_score(y_true, probabilities))
    else:
        metrics["roc_auc"] = None
        metrics["pr_auc"] = None
    metrics["confusion_matrix"] = confusion_matrix(y_true, predictions).tolist()
    return metrics


def train(training_path: Path, models_dir: Path, comparison_path: Path, seed: int = RANDOM_SEED):
    frame = pd.read_csv(training_path)
    if "hospital_accepted" not in frame.columns:
        raise ValueError("Training data has no hospital_accepted target.")
    if len(frame) < 100:
        raise ValueError("Insufficient synthetic training rows.")

    target = frame["hospital_accepted"].astype(int)
    groups = frame["request_id"].astype(str)
    excluded = {
        "request_id",
        "hospital_id",
        "hospital_accepted",
        "response",
    }
    feature_columns = [column for column in frame.columns if column not in excluded]
    categorical_columns = [
        column for column in feature_columns
        if frame[column].dtype == "object"
    ]
    numerical_columns = [
        column for column in feature_columns
        if column not in categorical_columns
    ]

    splitter = GroupShuffleSplit(
        n_splits=1,
        test_size=0.2,
        random_state=seed,
    )
    train_indices, test_indices = next(
        splitter.split(frame, target, groups=groups)
    )

    train_frame = frame.iloc[train_indices]
    test_frame = frame.iloc[test_indices]
    train_target = target.iloc[train_indices]
    test_target = target.iloc[test_indices]

    validation_groups = train_frame["request_id"].astype(str)
    validation_splitter = GroupShuffleSplit(
        n_splits=1,
        test_size=0.25,
        random_state=seed,
    )
    fit_indices, validation_indices = next(
        validation_splitter.split(
            train_frame,
            train_target,
            groups=validation_groups,
        )
    )

    fit_frame = train_frame.iloc[fit_indices]
    validation_frame = train_frame.iloc[validation_indices]
    fit_target = train_target.iloc[fit_indices]
    validation_target = train_target.iloc[validation_indices]

    models = {
        "LogisticRegression": LogisticRegression(
            max_iter=1000,
            class_weight="balanced",
            random_state=seed,
        ),
        "RandomForest": RandomForestClassifier(
            n_estimators=250,
            min_samples_leaf=5,
            class_weight="balanced",
            random_state=seed,
            n_jobs=-1,
        ),
        "GradientBoosting": GradientBoostingClassifier(random_state=seed),
        "HistGradientBoosting": HistGradientBoostingClassifier(
            random_state=seed,
            max_iter=200,
        ),
    }

    comparison_rows = []
    fitted_pipelines = {}
    for name, model in models.items():
        pipeline = build_pipeline(model, categorical_columns, numerical_columns)
        pipeline.fit(
            fit_frame[feature_columns],
            fit_target,
        )
        fitted_pipelines[name] = pipeline
        probabilities = pipeline.predict_proba(
            validation_frame[feature_columns]
        )[:, 1]
        metrics = evaluate_predictions(
            validation_target,
            probabilities,
        )
        comparison_rows.append({
            "model_name": name,
            **metrics,
        })

    comparison = pd.DataFrame(comparison_rows)
    comparison["selection_score"] = (
        comparison["pr_auc"].fillna(-1)
        + comparison["roc_auc"].fillna(-1)
        - 0.02 * (1 - comparison["f1"])
    )
    comparison = comparison.sort_values(
        ["selection_score", "pr_auc", "roc_auc"],
        ascending=False,
    )
    models_dir.mkdir(parents=True, exist_ok=True)
    comparison.to_csv(comparison_path, index=False)

    selected_name = str(comparison.iloc[0]["model_name"])
    selected_pipeline = build_pipeline(
        models[selected_name],
        categorical_columns,
        numerical_columns,
    )
    selected_pipeline.fit(
        train_frame[feature_columns],
        train_target,
    )

    test_probabilities = selected_pipeline.predict_proba(
        test_frame[feature_columns]
    )[:, 1]
    test_metrics = evaluate_predictions(
        test_target,
        test_probabilities,
    )

    artifact_path = models_dir / "selected_acceptance_model.joblib"
    joblib.dump(
        {
            "pipeline": selected_pipeline,
            "feature_columns": feature_columns,
            "categorical_columns": categorical_columns,
            "numerical_columns": numerical_columns,
            "model_name": selected_name,
            "random_seed": seed,
        },
        artifact_path,
    )

    metadata = {
        "model_name": selected_name,
        "version": "1.0.0",
        "training_date": datetime.now(timezone.utc).isoformat(),
        "dataset_source": "Synthetic hospital responses and operational capacity",
        "synthetic_data_flag": True,
        "random_seed": seed,
        "feature_names": feature_columns,
        "held_out_test_metrics": test_metrics,
        "model_limitations": [
            "Experimental prediction trained only on synthetic data",
            "Must not be used as a real-world hospital acceptance prediction",
            "Hospital groups and request groups are held apart using grouped splits",
            "Actual hospital availability and acceptance require a live verified backend",
        ],
    }
    (models_dir / "model_metadata.json").write_text(
        json.dumps(metadata, indent=2),
        encoding="utf-8",
    )
    pd.DataFrame([test_metrics]).to_csv(
        models_dir / "test_metrics.csv",
        index=False,
    )
    return comparison, selected_name, test_metrics


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--training-data",
        type=Path,
        default=ML_ROOT / "datasets" / "synthetic" / "training_data.csv",
    )
    parser.add_argument(
        "--models-dir",
        type=Path,
        default=ML_ROOT / "models",
    )
    parser.add_argument(
        "--comparison",
        type=Path,
        default=ML_ROOT / "models" / "model_comparison.csv",
    )
    parser.add_argument("--seed", type=int, default=RANDOM_SEED)
    args = parser.parse_args()
    comparison, selected, test_metrics = train(
        args.training_data,
        args.models_dir,
        args.comparison,
        args.seed,
    )
    print(comparison.to_string(index=False))
    print(f"Selected model: {selected}")
    print(f"Held-out test metrics: {test_metrics}")


if __name__ == "__main__":
    main()
