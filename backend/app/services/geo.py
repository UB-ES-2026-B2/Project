import math

from fastapi import HTTPException, status


def validate_bounds(min_lng: float, min_lat: float, max_lng: float, max_lat: float) -> None:
    """Valida los límites inclusivos de una zona en coordenadas geográficas."""
    if not (-90 <= min_lat <= 90 and -90 <= max_lat <= 90):
        detail = "Las latitudes deben estar entre -90 y 90 grados"
    elif not (-180 <= min_lng <= 180 and -180 <= max_lng <= 180):
        detail = "Las longitudes deben estar entre -180 y 180 grados"
    elif min_lat > max_lat:
        detail = "La latitud mínima no puede ser mayor que la máxima"
    elif min_lng > max_lng:
        detail = "La longitud mínima no puede ser mayor que la máxima"
    else:
        return

    raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=detail)


def parse_bbox(raw: str) -> tuple[float, float, float, float]:
    """Parsea min_lng,min_lat,max_lng,max_lat y valida sus límites geográficos."""
    error = HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        detail="bbox debe ser min_lng,min_lat,max_lng,max_lat",
    )
    values = raw.split(",")
    if len(values) != 4:
        raise error
    try:
        min_lng, min_lat, max_lng, max_lat = (float(value) for value in values)
    except ValueError as exc:
        raise error from exc
    if not all(math.isfinite(value) for value in (min_lng, min_lat, max_lng, max_lat)):
        raise error

    validate_bounds(min_lng, min_lat, max_lng, max_lat)
    return min_lng, min_lat, max_lng, max_lat
