from pathlib import Path

import pandas as pd


REQUIRED_COLUMNS = {
    "facility_id",
    "facility_name",
    "facility_type",
    "ownership",
    "address",
    "latitude",
    "longitude",
    "beds",
    "beds_applicability",
    "contact",
    "availability_status",
}


def load_processed_hospitals(path: Path | str) -> pd.DataFrame:
    dataset_path = Path(path)
    if not dataset_path.exists():
        raise FileNotFoundError(f"Processed healthcare dataset not found: {dataset_path}")

    frame = pd.read_csv(dataset_path)
    missing_columns = REQUIRED_COLUMNS - set(frame.columns)
    if missing_columns:
        raise ValueError(
            "Processed healthcare dataset is missing columns: "
            + ", ".join(sorted(missing_columns))
        )

    frame["latitude"] = pd.to_numeric(frame["latitude"], errors="coerce")
    frame["longitude"] = pd.to_numeric(frame["longitude"], errors="coerce")
    frame["beds"] = pd.to_numeric(frame["beds"], errors="coerce")

    return frame


def get_hospital_records(frame: pd.DataFrame) -> pd.DataFrame:
    hospital_types = {"Hospital", "Maternity Hospital", "Medical College Hospital",
                      "Specialty Hospital", "Health Centre"}
    hospitals = frame[
        frame["facility_type"].isin(hospital_types)
        | frame["beds_applicability"].eq("Applicable")
    ].copy()
    hospitals = hospitals[
        hospitals["facility_type"].astype(str).str.lower().isin(
            {value.lower() for value in hospital_types}
        )
    ]
    return hospitals
