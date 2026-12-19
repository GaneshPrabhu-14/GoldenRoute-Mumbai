from fastapi.testclient import TestClient

from ML.api.app import app


client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert "status" in response.json()


def test_model_info_endpoint():
    response = client.get("/model-info")
    assert response.status_code == 200
    assert "synthetic_data_warning" in response.json()


def test_acceptance_endpoint_probability_range_without_model():
    response = client.post(
        "/predict/acceptance",
        json={
            "candidate": {
                "hospital_id": "GR-TEST",
                "facility_type": "Hospital",
                "severity": 3,
            }
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["is_experimental"] is True
    if payload["acceptance_probability"] is not None:
        assert 0 <= payload["acceptance_probability"] <= 1
