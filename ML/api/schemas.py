from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class CandidateFeatures(BaseModel):
    model_config = ConfigDict(extra="allow")

    hospital_id: str
    facility_name: Optional[str] = None
    facility_type: Optional[str] = None
    emergency_type: Optional[str] = None
    severity: Optional[int] = Field(default=None, ge=1, le=5)
    ownership: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    route_distance_km: Optional[float] = Field(default=None, ge=0)
    eta_minutes: Optional[float] = Field(default=None, ge=0)
    available_beds: Optional[float] = Field(default=None, ge=0)
    available_icu_beds: Optional[float] = Field(default=None, ge=0)
    emergency_available: Optional[bool] = None
    time_of_day: Optional[int] = Field(default=None, ge=0, le=23)
    day_of_week: Optional[str] = None
    rainfall_mm: Optional[float] = Field(default=None, ge=0)
    temperature_c: Optional[float] = None
    weather_condition: Optional[str] = None
    required_facility_capability: Optional[str] = None
    availability_status: Optional[str] = None
    data_source: Optional[str] = None
    data_freshness: Optional[str] = None


class AcceptanceRequest(BaseModel):
    candidate: CandidateFeatures


class AcceptanceResponse(BaseModel):
    hospital_id: str
    acceptance_probability: Optional[float]
    model_version: str
    is_experimental: bool
    data_source: str
    warnings: list[str]


class RankRequest(BaseModel):
    patient_latitude: float = Field(ge=-90, le=90)
    patient_longitude: float = Field(ge=-180, le=180)
    emergency_type: str
    severity: int = Field(ge=1, le=5)
    required_facility_capability: Optional[str] = None
    candidates: list[CandidateFeatures]
    use_osrm: bool = True


class RankResponseItem(BaseModel):
    hospital_id: Optional[str]
    facility_name: Optional[str]
    facility_type: Optional[str]
    eligibility_status: str
    route_distance_km: Optional[float]
    eta_minutes: Optional[float]
    availability_status: Optional[str]
    acceptance_probability: Optional[float]
    model_version: Optional[str]
    ranking_score: float
    ranking_explanation: str
    data_source: Optional[str]
    data_freshness: Optional[str]
    warnings: list[str]


class RankResponse(BaseModel):
    ranked_candidates: list[RankResponseItem]
    is_experimental: bool
    data_source: str
    warnings: list[str]
