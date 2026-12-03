"""US 2.1: solicitudes de contacto o visita enviadas desde la ficha de un inmueble."""

import re
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, ConfigDict, EmailStr, StringConstraints, field_validator
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.lead import Lead
from app.models.property import Property

router = APIRouter(prefix="/v1/properties/{property_id}/leads", tags=["leads"])
DbSession = Annotated[Session, Depends(get_db)]
PropertyId = Annotated[int, Path(ge=1, le=2_147_483_647, description="Id del inmueble")]

MessageType = Literal["visit_request", "info_request", "other"]
PHONE_PATTERN = re.compile(r"^\+?[0-9]{9,15}$")
NOT_AVAILABLE = "El inmueble no existe o ya no está disponible"


class LeadCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sender_name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)
    ]
    sender_email: EmailStr
    sender_phone: str
    message_type: MessageType = "info_request"
    message: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=10, max_length=1000)
    ]

    @field_validator("sender_phone")
    @classmethod
    def valid_phone(cls, value: str) -> str:
        """Acepta espacios, guiones y paréntesis, pero guarda solo dígitos y el + inicial."""
        compact = re.sub(r"[\s\-().]", "", value)
        if not PHONE_PATTERN.fullmatch(compact):
            raise ValueError("Introduce un teléfono válido (9 a 15 dígitos, con + opcional)")
        return compact


class LeadCreated(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    property_id: int
    created_at: datetime


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=LeadCreated,
    responses={404: {"description": NOT_AVAILABLE}, 422: {"description": "Datos no válidos"}},
)
def create_lead(property_id: PropertyId, payload: LeadCreate, db: DbSession) -> Lead:
    """Guarda la solicitud para que el anunciante la vea en su panel (US 2.2)."""
    property_ = db.get(Property, property_id)
    if property_ is None or not property_.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=NOT_AVAILABLE)

    lead = Lead(property_id=property_.id, **payload.model_dump())
    db.add(lead)
    db.commit()
    db.refresh(lead)
    return lead
