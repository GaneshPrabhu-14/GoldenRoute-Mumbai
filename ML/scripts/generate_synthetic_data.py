import argparse
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys

import numpy as np
import pandas as pd


ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.data_loader import get_hospital_records, load_processed_hospitals


RANDOM_SEED = 42
EMERGENCY_TYPES = [
    "Cardiac Emergency",
    "Trauma",
    "Road Accident",
    "Respiratory Emergency",
    "Maternity Emergency",
    "General Emergency",
]
FACILITY_CAPABILITIES = [
    "Cardiac",
    "Trauma",
    "Respiratory",
    "Maternity",
    "General",
]


def generate_synthetic_data(output_dir: Path, seed: int = RANDOM_SEED) -> dict[str, pd.DataFrame]:
    rng = np.random.default_rng(seed)
    real_path = ML_ROOT / "datasets" / "processed" / "mumbai_hospitals.csv"
    facilities = load_processed_hospitals(real_path)
    hospitals = get_hospital_records(facilities)

    coordinate_rows = hospitals[
        hospitals["latitude"].notna() & hospitals["longitude"].notna()
    ]
    if coordinate_rows.empty:
        raise ValueError("No hospitals have source coordinates for synthetic request generation.")

    request_count = 1200
    starts = rng.choice(len(coordinate_rows), request_count)
    centers = coordinate_rows.iloc[starts]
    now = datetime.now(timezone.utc).replace(microsecond=0)

    emergency_type = rng.choice(EMERGENCY_TYPES, request_count)
    severity = rng.integers(1, 6, request_count)
    emergency_to_capability = {
        "Cardiac Emergency": "Cardiac",
        "Trauma": "Trauma",
        "Road Accident": "Trauma",
        "Respiratory Emergency": "Respiratory",
        "Maternity Emergency": "Maternity",
        "General Emergency": "General",
    }

    ambulance_requests = pd.DataFrame({
        "request_id": [f"SYNREQ-{index:05d}" for index in range(1, request_count + 1)],
        "emergency_type": emergency_type,
        "severity": severity,
        "patient_latitude": np.clip(
            centers["latitude"].to_numpy() + rng.normal(0, 0.055, request_count),
            18.80,
            19.40,
        ),
        "patient_longitude": np.clip(
            centers["longitude"].to_numpy() + rng.normal(0, 0.055, request_count),
            72.70,
            73.10,
        ),
        "request_timestamp": [
            (now - timedelta(minutes=int(value))).isoformat()
            for value in rng.integers(0, 7 * 24 * 60, request_count)
        ],
        "ambulance_id": [f"SYNAMB-{value:03d}" for value in rng.integers(1, 51, request_count)],
        "required_facility_capability": [
            emergency_to_capability[value] for value in emergency_type
        ],
        "is_synthetic": True,
    })

    hospital_capacity_rows = []
    for _, hospital in hospitals.iterrows():
        total_beds = int(rng.integers(80, 601))
        available_beds = int(rng.integers(0, total_beds + 1))
        total_icu = int(rng.integers(4, 61))
        available_icu = int(rng.integers(0, total_icu + 1))
        hospital_capacity_rows.append({
            "hospital_id": hospital["facility_id"],
            "total_beds": total_beds,
            "available_beds": available_beds,
            "total_icu_beds": total_icu,
            "available_icu_beds": available_icu,
            "emergency_available": bool(rng.choice([True, False], p=[0.75, 0.25])),
            "last_updated": now.isoformat(),
            "data_source": "synthetic_generated",
            "is_synthetic": True,
        })
    hospital_capacity = pd.DataFrame(hospital_capacity_rows)

    hospital_ids = hospital_capacity["hospital_id"].to_numpy()
    candidates_per_request = 3
    response_rows = []
    trip_rows = []
    request_rows = []

    for index, request in ambulance_requests.iterrows():
        selected = rng.choice(hospital_ids, candidates_per_request, replace=False)
        for candidate_index, hospital_id in enumerate(selected):
            capacity = hospital_capacity[hospital_capacity["hospital_id"] == hospital_id].iloc[0]
            severity = int(request["severity"])
            capability_fit = 0.12
            emergency_available = bool(capacity["emergency_available"])
            bed_fit = float(capacity["available_beds"] > 10)
            icu_fit = float(capacity["available_icu_beds"] > 2)
            simulated_acceptance_probability = (
                0.35
                + 0.07 * (5 - severity)
                + capability_fit
                + 0.10 * emergency_available
                + 0.05 * bed_fit
                + 0.04 * icu_fit
                + rng.normal(0, 0.08)
            )
            accepted = rng.random() < np.clip(simulated_acceptance_probability, 0.05, 0.95)
            response = "Accepted" if accepted else rng.choice(
                ["Declined", "No Response"],
                p=[0.75, 0.25],
            )
            response_rows.append({
                "response_id": f"SYNRES-{len(response_rows) + 1:06d}",
                "request_id": request["request_id"],
                "hospital_id": hospital_id,
                "response": response,
                "response_time_seconds": int(rng.integers(20, 901)),
                "decline_reason": "" if response == "Accepted" else (
                    "Capacity unavailable" if response == "Declined" else "No response"
                ),
                "is_synthetic": True,
            })

            route_distance = float(rng.uniform(2.0, 35.0))
            trip_rows.append({
                "trip_id": f"SYNTRIP-{len(trip_rows) + 1:06d}",
                "request_id": request["request_id"],
                "hospital_id": hospital_id,
                "route_distance_km": round(route_distance, 3),
                "estimated_eta_minutes": round(route_distance * rng.uniform(2.2, 4.1), 2),
                "actual_duration_minutes": round(route_distance * rng.uniform(2.5, 5.0), 2),
                "is_synthetic": True,
            })

    hospital_responses = pd.DataFrame(response_rows)
    hospital_responses["hospital_accepted"] = (
        hospital_responses["response"].eq("Accepted").astype(int)
    )
    ambulance_trips = pd.DataFrame(trip_rows)

    weather_rows = []
    weather_times = [now - timedelta(hours=value) for value in range(72)]
    weather_latitudes = np.linspace(18.85, 19.35, 6)
    weather_longitudes = np.linspace(72.75, 73.05, 6)
    for index, (latitude, longitude) in enumerate(
        [(lat, lon) for lat in weather_latitudes for lon in weather_longitudes]
    ):
        weather_time = weather_times[index % len(weather_times)]
        rainfall = float(rng.gamma(1.2, 3.5))
        temperature = float(rng.normal(29, 3))
        if rainfall > 20:
            condition = "Heavy Rain"
        elif rainfall > 5:
            condition = "Rain"
        else:
            condition = "Clear"
        weather_rows.append({
            "weather_id": f"SYNWX-{index + 1:04d}",
            "latitude": round(latitude, 6),
            "longitude": round(longitude, 6),
            "rainfall_mm": round(rainfall, 2),
            "temperature_c": round(temperature, 2),
            "weather_condition": condition,
            "recorded_at": weather_time.isoformat(),
            "is_synthetic": True,
        })
    weather = pd.DataFrame(weather_rows)

    output_dir.mkdir(parents=True, exist_ok=True)
    datasets = {
        "synthetic_ambulance_requests.csv": ambulance_requests,
        "synthetic_hospital_capacity.csv": hospital_capacity,
        "synthetic_hospital_responses.csv": hospital_responses,
        "synthetic_ambulance_trips.csv": ambulance_trips,
        "synthetic_weather_conditions.csv": weather,
    }
    for filename, frame in datasets.items():
        frame.to_csv(output_dir / filename, index=False)

    return datasets


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", type=Path, default=ML_ROOT / "datasets" / "synthetic")
    parser.add_argument("--seed", type=int, default=RANDOM_SEED)
    args = parser.parse_args()
    generate_synthetic_data(args.output_dir, args.seed)
    print(f"Synthetic datasets generated under {args.output_dir}")


if __name__ == "__main__":
    main()
