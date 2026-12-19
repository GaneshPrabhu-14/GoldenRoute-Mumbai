from pathlib import Path

import pandas as pd

from ML.src.data_loader import get_hospital_records, load_processed_hospitals
from ML.src.ranking import eligibility_check, rank_hospitals


ML_ROOT = Path(__file__).resolve().parents[1]
PROCESSSED = ML_ROOT / "datasets" / "processed" / "mumbai_hospitals.csv"


def test_real_dataset_loads():
    frame = load_processed_hospitals(PROCESSSED)
    assert len(frame) == 742
    assert "facility_id" in frame


def test_hospital_filter_excludes_dispensaries_and_uphcs():
    frame = load_processed_hospitals(PROCESSSED)
    hospitals = get_hospital_records(frame)
    assert not hospitals["facility_type"].isin(["Dispensary", "UPHC"]).any()


def test_synthetic_capacity_is_separate_and_nonnegative():
    path = ML_ROOT / "datasets" / "synthetic" / "synthetic_hospital_capacity.csv"
    if not path.exists():
        assert True
        return
    capacity = pd.read_csv(path)
    assert capacity["available_beds"].ge(0).all()
    assert (capacity["available_beds"] <= capacity["total_beds"]).all()
    assert (capacity["available_icu_beds"] <= capacity["total_icu_beds"]).all()
    assert capacity["is_synthetic"].eq(True).all()


def test_missing_coordinates_make_candidate_ineligible():
    status, warnings = eligibility_check({
        "facility_type": "Hospital",
        "latitude": None,
        "longitude": None,
        "emergency_available": True,
        "available_beds": 10,
        "available_icu_beds": 2,
    })
    assert status == "Ineligible"
    assert any("coordinates" in warning.lower() for warning in warnings)


def test_unknown_availability_is_ineligible():
    status, warnings = eligibility_check({
        "facility_type": "Hospital",
        "latitude": 19.05,
        "longitude": 72.85,
        "emergency_available": None,
        "available_beds": None,
        "available_icu_beds": None,
    })
    assert status == "Ineligible"
    assert any("unknown" in warning.lower() for warning in warnings)


def test_dispensary_is_never_ranked_eligible():
    status, warnings = eligibility_check({
        "facility_type": "Dispensary",
        "latitude": 19.05,
        "longitude": 72.85,
        "emergency_available": True,
    })
    assert status == "Ineligible"
    assert warnings


def test_no_eligible_candidates_still_returns_explanation():
    ranked = rank_hospitals([{
        "facility_id": "GR-TEST",
        "facility_name": "Test Dispensary",
        "facility_type": "Dispensary",
        "latitude": 19.05,
        "longitude": 72.85,
        "emergency_available": True,
    }])
    assert ranked[0]["eligibility_status"] == "Ineligible"
    assert "Ineligible" in ranked[0]["ranking_explanation"]
