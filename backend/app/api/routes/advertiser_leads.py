"""US 2.2: el anunciante consulta las solicitudes de contacto de sus anuncios."""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.routes.auth import CurrentUser
from app.db.session import get_db
from app.models.lead import Lead
from app.models.property import Property

router = APIRouter(prefix="/v1/advertiser/leads", tags=["advertiser leads"])
DbSession = Annotated[Session, Depends(get_db)]
LeadId = Annotated[int, Path(ge=1, le=2_147_483_647, description="Id de la solicitud")]

NOT_FOUND = "La solicitud no existe"
AUTH_RESPONSES = {401: {"description": "Sin token o token no válido"}}


class AdvertiserLead(BaseModel):
    id: int
    property_id: int
    property_title: str
    sender_name: str
    sender_email: str
    sender_phone: str
    message_type: str
    message: str
    is_read: bool
    created_at: datetime


class AdvertiserLeadPage(BaseModel):
    items: list[AdvertiserLead]
    total: int
    page: int
    page_size: int
    unread_count: int


def to_response(lead: Lead, property_title: str) -> AdvertiserLead:
    return AdvertiserLead(
        id=lead.id,
        property_id=lead.property_id,
        property_title=property_title,
        sender_name=lead.sender_name,
        sender_email=lead.sender_email,
        sender_phone=lead.sender_phone,
        message_type=lead.message_type,
        message=lead.message,
        is_read=lead.is_read,
        created_at=lead.created_at,
    )


@router.get("", response_model=AdvertiserLeadPage, responses=AUTH_RESPONSES)
def list_leads(
    user: CurrentUser,
    db: DbSession,
    property_id: Annotated[
        int | None, Query(ge=1, le=2_147_483_647, description="Solo las de este anuncio")
    ] = None,
    only_unread: Annotated[bool, Query(description="Solo las no leídas")] = False,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=50)] = 20,
) -> AdvertiserLeadPage:
    """Solicitudes de los anuncios del usuario, de la más reciente a la más antigua."""
    mine = (
        select(Lead, Property.title)
        .join(Property, Property.id == Lead.property_id)
        .where(Property.owner_id == user.id)
    )
    if property_id is not None:
        mine = mine.where(Lead.property_id == property_id)
    unread_count = db.scalar(
        select(func.count()).select_from(mine.where(Lead.is_read.is_(False)).subquery())
    )
    if only_unread:
        mine = mine.where(Lead.is_read.is_(False))
    total = db.scalar(select(func.count()).select_from(mine.subquery()))
    rows = db.execute(
        mine.order_by(Lead.created_at.desc(), Lead.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return AdvertiserLeadPage(
        items=[to_response(lead, title) for lead, title in rows],
        total=total or 0,
        page=page,
        page_size=page_size,
        unread_count=unread_count or 0,
    )


@router.patch(
    "/{lead_id}/read",
    response_model=AdvertiserLead,
    responses={**AUTH_RESPONSES, 404: {"description": NOT_FOUND}},
)
def mark_as_read(lead_id: LeadId, user: CurrentUser, db: DbSession) -> AdvertiserLead:
    """Marca la solicitud como leída. Una solicitud de un anuncio ajeno responde 404."""
    row = db.execute(
        select(Lead, Property.title)
        .join(Property, Property.id == Lead.property_id)
        .where(Lead.id == lead_id, Property.owner_id == user.id)
    ).first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NOT_FOUND)
    lead, title = row
    lead.is_read = True
    db.commit()
    db.refresh(lead)
    return to_response(lead, title)


@router.delete(
    "/{lead_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    responses={
        **AUTH_RESPONSES,
        204: {"description": "Solicitud eliminada"},
        404: {"description": NOT_FOUND},
    },
)
def delete_lead(lead_id: LeadId, user: CurrentUser, db: DbSession) -> Response:
    """Elimina una solicitud de los anuncios del usuario. Una solicitud ajena responde 404."""
    lead = db.scalar(
        select(Lead)
        .join(Property, Property.id == Lead.property_id)
        .where(Lead.id == lead_id, Property.owner_id == user.id)
    )
    if lead is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NOT_FOUND)
    db.delete(lead)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
