from dataclasses import dataclass

import requests


@dataclass
class RoutingResult:
    status: str
    route_distance_km: float | None = None
    eta_minutes: float | None = None
    warning: str = ""


def osrm_route(
    origin_latitude: float,
    origin_longitude: float,
    destination_latitude: float,
    destination_longitude: float,
    base_url: str = "https://router.project-osrm.org",
    timeout_seconds: float = 8.0,
) -> RoutingResult:
    url = (
        f"{base_url.rstrip('/')}/route/v1/driving/"
        f"{origin_longitude},{origin_latitude};"
        f"{destination_longitude},{destination_latitude}"
    )
    try:
        response = requests.get(
            url,
            params={"overview": "false", "steps": "false"},
            timeout=timeout_seconds,
        )
        response.raise_for_status()
        payload = response.json()
        route = payload.get("routes", [])[0] if payload.get("routes") else None
        if not route:
            return RoutingResult(
                status="routing_unavailable",
                warning="OSRM returned no route.",
            )
        return RoutingResult(
            status="available",
            route_distance_km=round(float(route["distance"]) / 1000.0, 3),
            eta_minutes=round(float(route["duration"]) / 60.0, 2),
        )
    except requests.RequestException as error:
        return RoutingResult(
            status="routing_unavailable",
            warning=f"OSRM routing unavailable: {error}",
        )
