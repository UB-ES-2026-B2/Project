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
