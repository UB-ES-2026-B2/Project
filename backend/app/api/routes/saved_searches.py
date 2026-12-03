"""US 1.8.1: CRUD de las búsquedas guardadas de cada usuario."""

from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Path, Response, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.routes.auth import CurrentUser
from app.api.routes.properties import OperationType, PropertyType, SortOrder, check_range
from app.db.session import get_db
from app.models.saved_search import SavedSearch
from app.models.user import User

router = APIRouter(prefix="/v1/saved-searches", tags=["saved searches"])
DbSession = Annotated[Session, Depends(get_db)]
SearchId = Annotated[int, Path(ge=1, le=2_147_483_647, description="Id de la búsqueda")]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]

NOT_FOUND = "La búsqueda guardada no existe"
AUTH_RESPONSES = {401: {"description": "Sin token o token no válido"}}
OWNER_RESPONSES = {**AUTH_RESPONSES, 404: {"description": NOT_FOUND}}


class SavedSearchFilters(BaseModel):
    """Los mismos parámetros que acepta GET /api/v1/properties."""

    model_config = ConfigDict(extra="forbid")

    location_id: int | None = Field(default=None, ge=1)
    location: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None = None
    operation_type: OperationType | None = None
    property_types: list[PropertyType] | None = Field(default=None, max_length=6)
    min_price: float | None = Field(default=None, ge=0)
    max_price: float | None = Field(default=None, ge=0)
    min_rooms: int | None = Field(default=None, ge=0, le=50)
    min_surface: int | None = Field(default=None, ge=0)
    max_surface: int | None = Field(default=None, ge=0)
    sort: SortOrder | None = None


class SavedSearchCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name
    filters: SavedSearchFilters
    notifications_enabled: bool = True


class SavedSearchUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name | None = None
    notifications_enabled: bool | None = None


class SavedSearchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    filters: dict[str, Any]
    notifications_enabled: bool
    created_at: datetime
    updated_at: datetime


class SavedSearchListResponse(BaseModel):
    items: list[SavedSearchResponse]


def owned_search(db: Session, search_id: int, user: User) -> SavedSearch:
    """Una búsqueda de otro usuario responde 404, igual que una que no existe."""
    search = db.get(SavedSearch, search_id)
    if search is None or search.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NOT_FOUND)
    return search


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=SavedSearchResponse,
    responses={**AUTH_RESPONSES, 422: {"description": "Nombre o filtros no válidos"}},
)
def create_saved_search(
    payload: SavedSearchCreate, user: CurrentUser, db: DbSession
) -> SavedSearch:
    filters = payload.filters
    check_range(
        "El precio mínimo no puede ser mayor que el máximo", filters.min_price, filters.max_price
    )
    check_range(
        "La superficie mínima no puede ser mayor que la máxima",
        filters.min_surface,
        filters.max_surface,
    )
    search = SavedSearch(
        user_id=user.id,
        name=payload.name,
        # Solo se guardan los filtros que tienen valor.
        filters=filters.model_dump(exclude_none=True),
        notifications_enabled=payload.notifications_enabled,
    )
    db.add(search)
    db.commit()
    db.refresh(search)
    return search


@router.get("", response_model=SavedSearchListResponse, responses=AUTH_RESPONSES)
def list_saved_searches(user: CurrentUser, db: DbSession) -> SavedSearchListResponse:
    """Búsquedas del usuario, de la más reciente a la más antigua."""
    searches = db.scalars(
        select(SavedSearch)
        .where(SavedSearch.user_id == user.id)
        .order_by(SavedSearch.created_at.desc(), SavedSearch.id.desc())
    ).all()
    return SavedSearchListResponse(
        items=[SavedSearchResponse.model_validate(search) for search in searches]
    )


@router.patch("/{search_id}", response_model=SavedSearchResponse, responses=OWNER_RESPONSES)
def update_saved_search(
    search_id: SearchId, payload: SavedSearchUpdate, user: CurrentUser, db: DbSession
) -> SavedSearch:
    """Cambia el nombre o activa/desactiva los avisos sin borrar la búsqueda."""
    search = owned_search(db, search_id, user)
    for field, value in payload.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(search, field, value)
    db.commit()
    db.refresh(search)
    return search


@router.delete(
    "/{search_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    responses=OWNER_RESPONSES,
)
def delete_saved_search(search_id: SearchId, user: CurrentUser, db: DbSession) -> Response:
    search = owned_search(db, search_id, user)
    db.delete(search)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
