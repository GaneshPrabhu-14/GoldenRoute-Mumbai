import argparse
from pathlib import Path

import joblib
import matplotlib.pyplot as plt
import pandas as pd
from sklearn.metrics import (
    ConfusionMatrixDisplay,
    PrecisionRecallDisplay,
    RocCurveDisplay,
)
from sklearn.model_selection import GroupShuffleSplit


ML_ROOT = Path(__file__).resolve().parents[1]


def generate_evaluation_artifacts(
    training_path: Path,
    model_path: Path,
    output_dir: Path,
    seed: int = 42,
) -> None:
    frame = pd.read_csv(training_path)
    artifact = joblib.load(model_path)
    pipeline = artifact["pipeline"]
    feature_columns = artifact["feature_columns"]
    target = frame["hospital_accepted"].astype(int)
    groups = frame["request_id"].astype(str)

    split = GroupShuffleSplit(
        n_splits=1,
        test_size=0.2,
        random_state=seed,
    )
    _, test_indices = next(split.split(frame, target, groups=groups))
    test_frame = frame.iloc[test_indices]
    test_target = target.iloc[test_indices]
    probabilities = pipeline.predict_proba(test_frame[feature_columns])[:, 1]
    predictions = (probabilities >= 0.5).astype(int)

    output_dir.mkdir(parents=True, exist_ok=True)

    fig, ax = plt.subplots(figsize=(6, 5))
    ConfusionMatrixDisplay.from_predictions(
        test_target,
        predictions,
        ax=ax,
    )
    ax.set_title("Synthetic Model Confusion Matrix")
    fig.tight_layout()
    fig.savefig(output_dir / "confusion_matrix.png", dpi=150)
    plt.close(fig)

    fig, ax = plt.subplots(figsize=(6, 5))
    RocCurveDisplay.from_predictions(test_target, probabilities, ax=ax)
    ax.set_title("Synthetic Model ROC Curve")
    fig.tight_layout()
    fig.savefig(output_dir / "roc_curve.png", dpi=150)
    plt.close(fig)

    fig, ax = plt.subplots(figsize=(6, 5))
    PrecisionRecallDisplay.from_predictions(test_target, probabilities, ax=ax)
    ax.set_title("Synthetic Model Precision-Recall Curve")
    fig.tight_layout()
    fig.savefig(output_dir / "precision_recall_curve.png", dpi=150)
    plt.close(fig)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--training-data",
        type=Path,
        default=ML_ROOT / "datasets" / "synthetic" / "training_data.csv",
    )
    parser.add_argument(
        "--model",
        type=Path,
        default=ML_ROOT / "models" / "selected_acceptance_model.joblib",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=ML_ROOT / "models" / "plots",
    )
    args = parser.parse_args()
    generate_evaluation_artifacts(
        args.training_data,
        args.model,
        args.output_dir,
    )
    print(f"Evaluation plots saved to {args.output_dir}")


if __name__ == "__main__":
    main()
