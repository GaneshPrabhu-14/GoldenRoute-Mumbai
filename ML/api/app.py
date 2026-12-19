import json
from pathlib import Path

from fastapi import FastAPI, HTTPException

from ML.src.prediction import load_acceptance_model, predict_acceptance
from ML.src.ranking import rank_hospitals
from ML.src.routing import osrm_route
from .schemas import (
    AcceptanceRequest,
    AcceptanceResponse,
    RankRequest,
    RankResponse,
)


ML_ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = ML_ROOT / "models" / "selected_acceptance_model.joblib"
METADATA_PATH = ML_ROOT / "models" / "model_metadata.json"

app = FastAPI(
    title="GoldenRoute ML Service",
    version="1.0.0",
)

model_artifact = load_acceptance_model(MODEL_PATH)
metadata = (
    json.loads(METADATA_PATH.read_text(encoding="utf-8"))
    if METADATA_PATH.exists()
    else {}
)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_available": model_artifact is not None,
    }


@app.get("/model-info")
def model_info():
    if not metadata:
        return {
            "model_name": "Unavailable",
            "model_version": "Unavailable",
            "training_dataset_type": "Synthetic",
            "synthetic_data_warning": (
                "No trained model metadata is available. "
                "This service must not be used for real hospital acceptance decisions."
            ),
            "evaluation_summary": {},
            "model_limitations": ["Model artifacts missing."],
        }
    return {
        "model_name": metadata.get("model_name"),
        "model_version": metadata.get("version"),
        "training_dataset_type": "Synthetic",
        "synthetic_data_warning": (
            "Experimental model trained only on synthetic hospital responses."
        ),
        "evaluation_summary": metadata.get("held_out_test_metrics", {}),
        "model_limitations": metadata.get("model_limitations", []),
    }


@app.post("/predict/acceptance", response_model=AcceptanceResponse)
def predict_acceptance_endpoint(request: AcceptanceRequest):
    candidate = request.candidate.model_dump()
    probability = predict_acceptance(model_artifact, candidate)
    warnings = [
        "Experimental probability based only on synthetic training data.",
    ]
    if probability is None:
        warnings.append("Model unavailable; no ML acceptance probability returned.")
    return AcceptanceResponse(
        hospital_id=request.candidate.hospital_id,
        acceptance_probability=probability,
        model_version=metadata.get("version", "Unavailable"),
        is_experimental=True,
        data_source="Synthetic model",
        warnings=warnings,
    )


@app.post("/rank-hospitals", response_model=RankResponse)
def rank_hospitals_endpoint(request: RankRequest):
    candidate_rows = []
    warnings = []

    for candidate_model in request.candidates:
        candidate = candidate_model.model_dump()
        candidate["emergency_type"] = request.emergency_type
        candidate["severity"] = request.severity
        candidate["required_facility_capability"] = (
            request.required_facility_capability
            or candidate.get("required_facility_capability")
        )
        candidate["model_version"] = metadata.get("version", "Unavailable")

        if (
            request.use_osrm
            and candidate.get("latitude") is not None
            and candidate.get("longitude") is not None
        ):
            route = osrm_route(
                request.patient_latitude,
                request.patient_longitude,
                float(candidate["latitude"]),
                float(candidate["longitude"]),
            )
            if route.status == "available":
                candidate["route_distance_km"] = route.route_distance_km
                candidate["eta_minutes"] = route.eta_minutes
            else:
                warnings.append(
                    f"{candidate['hospital_id']}: {route.warning}"
                )

        probability = predict_acceptance(model_artifact, candidate)
        candidate["acceptance_probability"] = probability
        candidate_rows.append(candidate)

    ranked = rank_hospitals(
        candidate_rows,
        acceptance_probability_getter=None,
    )
    return RankResponse(
        ranked_candidates=ranked,
        is_experimental=True,
        data_source="Static facility data + synthetic model",
        warnings=warnings,
    )
