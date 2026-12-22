"""US 1.3.1: autocompletado de ubicaciones del buscador."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import String, case, func, select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.location import Location
from app.models.territory import Territory

router = APIRouter(prefix="/v1/locations", tags=["locations"])
DbSession = Annotated[Session, Depends(get_db)]

MIN_QUERY_LENGTH = 3
MAX_SUGGESTIONS = 50


class LocationSuggestion(BaseModel):
    id: str
    name: str
    type: Literal["city", "district", "neighborhood", "postal_code"]


TerritoryLevel = Literal["region", "province", "municipality", "neighborhood"]
HIERARCHY_LEVELS: tuple[TerritoryLevel, ...] = (
    "region",
    "province",
    "municipality",
    "neighborhood",
)


class Breadcrumb(BaseModel):
    level: TerritoryLevel
    name: str
    bbox: list[float] = Field(min_length=4, max_length=4)


class HierarchyResponse(BaseModel):
    breadcrumbs: list[Breadcrumb]


@router.get("/hierarchy", response_model=HierarchyResponse)
def get_location_hierarchy(
    db: DbSession,
    lat: Annotated[float, Query(ge=-90, le=90, description="Latitud WGS84")],
    lng: Annotated[float, Query(ge=-180, le=180, description="Longitud WGS84")],
    zoom: Annotated[int | None, Query(ge=0, le=22, description="Zoom actual del mapa")] = None,
) -> HierarchyResponse:
    """Devuelve el territorio más pequeño de cada nivel que contiene el punto."""
    # El zoom limita el detalle visible; sin zoom se devuelve la jerarquía completa.
    if zoom is not None:
        max_level = 0 if zoom < 7 else 1 if zoom < 10 else 2 if zoom < 13 else 3
        levels = HIERARCHY_LEVELS[: max_level + 1]
    else:
        levels = HIERARCHY_LEVELS

    bbox_area = (Territory.max_lng - Territory.min_lng) * (Territory.max_lat - Territory.min_lat)
    ranked = (
        select(
            Territory.level.label("level"),
            Territory.name.label("name"),
            Territory.min_lng.label("min_lng"),
            Territory.min_lat.label("min_lat"),
            Territory.max_lng.label("max_lng"),
            Territory.max_lat.label("max_lat"),
            func.row_number()
            .over(
                partition_by=Territory.level,
                order_by=(bbox_area.asc(), Territory.id.asc()),
            )
            .label("area_rank"),
        )
        .where(
            Territory.level.in_(levels),
            Territory.min_lng <= lng,
            Territory.max_lng >= lng,
            Territory.min_lat <= lat,
            Territory.max_lat >= lat,
        )
        .subquery()
    )
    level_order = case(
        (ranked.c.level == "region", 0),
        (ranked.c.level == "province", 1),
        (ranked.c.level == "municipality", 2),
        (ranked.c.level == "neighborhood", 3),
    )
    rows = db.execute(
        select(
            ranked.c.level,
            ranked.c.name,
            ranked.c.min_lng,
            ranked.c.min_lat,
            ranked.c.max_lng,
            ranked.c.max_lat,
        )
        .where(ranked.c.area_rank == 1)
        .order_by(level_order)
    ).all()
    return HierarchyResponse(
        breadcrumbs=[
            Breadcrumb(
                level=row.level,
                name=row.name,
                bbox=[row.min_lng, row.min_lat, row.max_lng, row.max_lat],
            )
            for row in rows
        ]
    )


def escape_like(value: str) -> str:
    # lo que escribe el usuario se busca tal cual, sin comodines de like
    for char in ("/", "%", "_"):
        value = value.replace(char, f"/{char}")
    return value


@router.get("/suggest", response_model=list[LocationSuggestion])
def suggest_locations(
    db: DbSession,
    q: str = Query(max_length=100, description="Texto que escribe el usuario"),
) -> list[LocationSuggestion]:
    """Hasta 50 ubicaciones que contienen `q`, primero las que empiezan por `q`.

    Con menos de 3 caracteres devuelve una lista vacía: el buscador llama mientras se escribe.
    """
    text = q.strip()
    if len(text) < MIN_QUERY_LENGTH:
        return []

    # misma expresion que el indice ix_locations_name_trgm, si cambia postgres no lo usa
    name = func.f_unaccent(func.lower(Location.name), type_=String)
    term = func.f_unaccent(func.lower(escape_like(text)), type_=String)
    starts_with_q = case((name.like(term + "%", escape="/"), 0), else_=1)

    locations = db.scalars(
        select(Location)
        .where(name.like("%" + term + "%", escape="/"))
        .order_by(starts_with_q, func.length(Location.name), Location.name)
        .limit(MAX_SUGGESTIONS)
    ).all()
    return [
        LocationSuggestion(id=str(location.id), name=location.name, type=location.type)
        for location in locations
    ]
