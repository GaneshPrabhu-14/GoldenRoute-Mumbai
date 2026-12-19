from pathlib import Path

import joblib


def load_acceptance_model(model_path: Path):
    if not model_path.exists():
        return None
    return joblib.load(model_path)


def predict_acceptance(model_artifact, candidate: dict) -> float | None:
    if model_artifact is None:
        return None
    features = model_artifact["feature_columns"]
    row = {}
    for feature in features:
        row[feature] = candidate.get(feature)
    import pandas as pd

    probability = model_artifact["pipeline"].predict_proba(
        pd.DataFrame([row])
    )[0, 1]
    return round(float(probability), 6)
