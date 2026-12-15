"""US 2.1: solicitud de contacto o visita desde la ficha del inmueble."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.lead import Lead
from app.models.property import Property

# Reutiliza los fixtures PostgreSQL con savepoint y la configuración de autenticación.
from tests.test_auth import auth_settings, client, db  # noqa: F401


def listing(db: Session, **extra) -> Property:  # noqa: F811
    property_ = Property(
        title="Piso con terraza",
        location="Barcelona",
        price=250000,
        bedrooms=2,
        bathrooms=1,
        area=80,
        **extra,
    )
    db.add(property_)
    db.flush()
    return property_


def payload(**extra) -> dict:
    return {
        "sender_name": "Laura Gómez",
        "sender_email": "laura@example.com",
        "sender_phone": "+34 612 34 56 78",
        "message_type": "visit_request",
        "message": "Hola, me gustaría concertar una visita este sábado por la mañana.",
    } | extra


def url(property_id: int) -> str:
    return f"/api/v1/properties/{property_id}/leads"


def test_creates_the_lead_without_login(client: TestClient, db: Session) -> None:  # noqa: F811
    prop = listing(db)

    response = client.post(url(prop.id), json=payload())

    assert response.status_code == 201
    body = response.json()
    assert body["property_id"] == prop.id
    lead = db.get(Lead, body["id"])
    assert lead.sender_phone == "+34612345678"
    assert lead.is_read is False
    assert lead.message_type == "visit_request"


def test_message_type_defaults_to_info_request(client: TestClient, db: Session) -> None:  # noqa: F811
    prop = listing(db)
    data = payload()
    del data["message_type"]

    response = client.post(url(prop.id), json=data)

    assert db.get(Lead, response.json()["id"]).message_type == "info_request"


@pytest.mark.parametrize(
    "extra",
    [
        {"sender_email": "no-es-un-email"},
        {"sender_phone": "12345"},
        {"sender_phone": "telefono"},
        {"sender_name": " "},
        {"message": "Hola"},
        {"message_type": "spam"},
        {"owner_id": 1},
    ],
    ids=["email", "short-phone", "text-phone", "blank-name", "short-message", "type", "extra"],
)
def test_rejects_invalid_data(client: TestClient, db: Session, extra: dict) -> None:  # noqa: F811
    prop = listing(db)

    assert client.post(url(prop.id), json=payload(**extra)).status_code == 422
    assert db.query(Lead).filter_by(property_id=prop.id).count() == 0


def test_unknown_or_inactive_property_is_404(client: TestClient, db: Session) -> None:  # noqa: F811
    inactive = listing(db, is_active=False)

    assert client.post(url(999_999_999), json=payload()).status_code == 404
    response = client.post(url(inactive.id), json=payload())
    assert response.status_code == 404
    assert response.json() == {"detail": "El inmueble no existe o ya no está disponible"}


def test_deleting_the_property_deletes_its_leads(client: TestClient, db: Session) -> None:  # noqa: F811
    prop = listing(db)
    lead_id = client.post(url(prop.id), json=payload()).json()["id"]

    db.delete(prop)
    db.flush()
    db.expire_all()

    assert db.get(Lead, lead_id) is None
