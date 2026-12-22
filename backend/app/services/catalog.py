"""Filtros del catálogo. Los usan el listado (GET /api/v1/properties) y los avisos de
búsquedas guardadas (US 1.8.3), para que un aviso encuentre lo mismo que la búsqueda."""

from sqlalchemy import ColumnElement, or_, select

from app.models.location import Location
from app.models.property import Property


def in_location(location_id: int) -> ColumnElement[bool]:
    # una ciudad abarca sus barrios y codigos postales, un barrio o un cp solo a si mismo
    area = select(Location.id).where(
        or_(Location.id == location_id, Location.parent_id == location_id)
    )
    return or_(Property.neighborhood_id.in_(area), Property.postal_code_id.in_(area))


def catalog_filters(
    *,
    location_id: int | None = None,
    operation_type: str | None = None,
    property_types: list[str] | None = None,
    min_price: float | None = None,
    max_price: float | None = None,
    min_rooms: int | None = None,
    min_surface: int | None = None,
    max_surface: int | None = None,
) -> list[ColumnElement[bool]]:
    """Condiciones de SQL de los filtros que llegan; los que valen None no filtran."""
    conditions: list[ColumnElement[bool]] = []
    if min_price is not None:
        conditions.append(Property.price >= min_price)
    if max_price is not None:
        conditions.append(Property.price <= max_price)
    if min_rooms is not None:
        conditions.append(Property.bedrooms >= min_rooms)
    if min_surface is not None:
        conditions.append(Property.area >= min_surface)
    if max_surface is not None:
        conditions.append(Property.area <= max_surface)
    if location_id is not None:
        conditions.append(in_location(location_id))
    if operation_type is not None:
        conditions.append(Property.operation_type == operation_type)
    if property_types:
        conditions.append(Property.property_type.in_(set(property_types)))
    return conditions
