from datetime import datetime, timedelta, timezone
from typing import Iterable


HOSPITAL_TYPES = {
    "hospital",
    "maternity hospital",
    "medical college hospital",
    "specialty hospital",
    "health centre",
    "health center",
}


def eligibility_check(candidate: dict) -> tuple[str, list[str]]:
    warnings = []
    facility_type = str(candidate.get("facility_type") or "").strip().lower()
    if facility_type not in HOSPITAL_TYPES:
        return "Ineligible", ["Facility is not a hospital-type facility."]

    latitude = candidate.get("latitude")
    longitude = candidate.get("longitude")
    if latitude is None or longitude is None:
        return "Ineligible", ["Verified facility coordinates are missing."]

    if not (18.8 <= float(latitude) <= 19.4 and 72.7 <= float(longitude) <= 73.1):
        return "Ineligible", ["Coordinates are outside the Mumbai sanity bounds."]

    required_capability = str(candidate.get("required_facility_capability") or "").lower()
    if required_capability == "maternity" and "maternity" not in facility_type:
        warnings.append("Facility maternity capability is not verified.")
    elif required_capability in {"cardiac", "trauma", "respiratory"}:
        warnings.append(f"{required_capability.title()} capability is not verified.")

    emergency_available = candidate.get("emergency_available")
    if emergency_available is None:
        return "Ineligible", ["Emergency availability is unknown."]
    if str(emergency_available).lower() in {"false", "0", "no", "none"}:
        return "Ineligible", ["Emergency service is not available."]

    for field in ("available_beds", "available_icu_beds"):
        value = candidate.get(field)
        if value is None:
            warnings.append(f"{field} is unknown.")
        elif float(value) < 0:
            return "Ineligible", [f"{field} cannot be negative."]

    freshness = candidate.get("data_freshness")
    if freshness:
        try:
            updated = datetime.fromisoformat(str(freshness).replace("Z", "+00:00"))
            if updated.tzinfo is None:
                updated = updated.replace(tzinfo=timezone.utc)
            if datetime.now(timezone.utc) - updated > timedelta(minutes=30):
                warnings.append("Operational data is stale.")
        except ValueError:
            warnings.append("Operational data freshness is unparseable.")
    elif candidate.get("availability_status") != "Synthetic":
        warnings.append("Operational data freshness is unknown.")

    return "Eligible", warnings


def rank_hospitals(
    candidates: Iterable[dict],
    acceptance_probability_getter=None,
) -> list[dict]:
    ranked = []
    for candidate in candidates:
        status, warnings = eligibility_check(candidate)
        route_distance = candidate.get("route_distance_km")
        eta = candidate.get("eta_minutes")
        probability = (
            acceptance_probability_getter(candidate)
            if status == "Eligible" and acceptance_probability_getter
            else candidate.get("acceptance_probability")
        )
        if status == "Eligible" and probability is None:
            probability = 0.5
            warnings.append("ML acceptance probability unavailable; rule-based neutral fallback used.")

        distance_score = 0.0
        if route_distance is not None:
            distance_score = max(0.0, 1.0 - float(route_distance) / 50.0)
        eta_score = 0.0
        if eta is not None:
            eta_score = max(0.0, 1.0 - float(eta) / 120.0)
        probability_score = float(probability or 0.0)
        ranking_score = (
            0.40 * distance_score
            + 0.30 * eta_score
            + 0.30 * probability_score
        ) if status == "Eligible" else 0.0

        ranked.append({
            "hospital_id": candidate.get("hospital_id") or candidate.get("facility_id"),
            "facility_name": candidate.get("facility_name"),
            "facility_type": candidate.get("facility_type"),
            "eligibility_status": status,
            "route_distance_km": route_distance,
            "eta_minutes": eta,
            "availability_status": candidate.get("availability_status"),
            "acceptance_probability": probability,
            "model_version": candidate.get("model_version"),
            "ranking_score": round(ranking_score, 6),
            "ranking_explanation": (
                "Eligible: distance, ETA and acceptance probability used."
                if status == "Eligible"
                else "Ineligible: hard eligibility rules failed."
            ),
            "data_source": candidate.get("data_source", "Static facility data"),
            "data_freshness": candidate.get("data_freshness"),
            "warnings": warnings,
        })

    ranked.sort(
        key=lambda row: (
            row["eligibility_status"] == "Eligible",
            row["ranking_score"],
        ),
        reverse=True,
    )
    return ranked
