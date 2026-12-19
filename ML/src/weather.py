from dataclasses import dataclass

import requests


@dataclass
class WeatherResult:
    status: str
    rainfall_mm: float | None = None
    temperature_c: float | None = None
    weather_condition: str = "Unknown"
    data_source: str = ""
    warning: str = ""


def open_meteo_weather(
    latitude: float,
    longitude: float,
    timeout_seconds: float = 8.0,
) -> WeatherResult:
    url = "https://api.open-meteo.com/v1/forecast"
    try:
        response = requests.get(
            url,
            params={
                "latitude": latitude,
                "longitude": longitude,
                "current": "temperature_2m,precipitation",
                "timezone": "auto",
            },
            timeout=timeout_seconds,
        )
        response.raise_for_status()
        current = response.json().get("current", {})
        if not current:
            return WeatherResult(
                status="weather_unavailable",
                warning="Open-Meteo returned no current weather.",
            )
        return WeatherResult(
            status="available",
            rainfall_mm=float(current.get("precipitation") or 0.0),
            temperature_c=float(current.get("temperature_2m"))
            if current.get("temperature_2m") is not None
            else None,
            weather_condition="Live",
            data_source="Open-Meteo",
        )
    except requests.RequestException as error:
        return WeatherResult(
            status="weather_unavailable",
            warning=f"Open-Meteo unavailable: {error}",
        )
