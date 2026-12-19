import argparse
from pathlib import Path

import pandas as pd


ML_ROOT = Path(__file__).resolve().parents[1]


def prepare_training_data(synthetic_dir: Path) -> pd.DataFrame:
    requests = pd.read_csv(synthetic_dir / "synthetic_ambulance_requests.csv")
    capacity = pd.read_csv(synthetic_dir / "synthetic_hospital_capacity.csv")
    responses = pd.read_csv(synthetic_dir / "synthetic_hospital_responses.csv")
    trips = pd.read_csv(synthetic_dir / "synthetic_ambulance_trips.csv")
    weather = pd.read_csv(synthetic_dir / "synthetic_weather_conditions.csv")

    requests["request_timestamp"] = pd.to_datetime(
        requests["request_timestamp"], utc=True, errors="coerce"
    )
    requests["time_of_day"] = requests["request_timestamp"].dt.hour
    requests["day_of_week"] = requests["request_timestamp"].dt.day_name()

    frame = responses.merge(
        requests,
        on="request_id",
        how="left",
        validate="many_to_one",
    )
    frame = frame.merge(
        trips[
            [
                "request_id",
                "hospital_id",
                "route_distance_km",
                "estimated_eta_minutes",
            ]
        ],
        on=["request_id", "hospital_id"],
        how="left",
        validate="one_to_one",
    )
    capacity = capacity.drop(columns=["is_synthetic"])
    frame = frame.merge(
        capacity,
        left_on="hospital_id",
        right_on="hospital_id",
        how="left",
        validate="many_to_one",
    )

    weather_points = weather[
        ["latitude", "longitude", "rainfall_mm", "temperature_c", "weather_condition"]
    ]
    nearest = weather_points.iloc[
        ((weather_points["latitude"] - frame["patient_latitude"].mean()).abs().argsort()[:1])
    ]
    fallback_rainfall = float(nearest["rainfall_mm"].mean())
    fallback_temperature = float(nearest["temperature_c"].mean())
    fallback_condition = str(nearest["weather_condition"].mode().iloc[0])

    frame["rainfall_mm"] = fallback_rainfall
    frame["temperature_c"] = fallback_temperature
    frame["weather_condition"] = fallback_condition

    real_hospitals = pd.read_csv(
        ML_ROOT / "datasets" / "processed" / "mumbai_hospitals.csv"
    )
    real_hospitals = real_hospitals[
        ["facility_id", "facility_type", "ownership"]
    ].rename(columns={"facility_id": "hospital_id"})
    frame = frame.merge(
        real_hospitals,
        on="hospital_id",
        how="left",
        validate="many_to_one",
    )

    frame["is_synthetic"] = True

    feature_columns = [
        "emergency_type",
        "severity",
        "facility_type",
        "ownership",
        "route_distance_km",
        "estimated_eta_minutes",
        "available_beds",
        "available_icu_beds",
        "emergency_available",
        "time_of_day",
        "day_of_week",
        "rainfall_mm",
        "temperature_c",
        "weather_condition",
    ]

    return frame[
        ["request_id", "hospital_id", "hospital_accepted", "response"] + feature_columns
    ].dropna(subset=["facility_type"])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--synthetic-dir", type=Path, default=ML_ROOT / "datasets" / "synthetic")
    parser.add_argument("--output", type=Path, default=ML_ROOT / "datasets" / "synthetic" / "training_data.csv")
    args = parser.parse_args()
    frame = prepare_training_data(args.synthetic_dir)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(args.output, index=False)
    print(f"Training rows: {len(frame)}")
    print(f"Training data saved to {args.output}")


if __name__ == "__main__":
    main()
