"""US 2.2: el anunciante consulta y marca como leídas las solicitudes de sus anuncios."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.lead import Lead
from app.models.property import Property

# Reutiliza los fixtures PostgreSQL con savepoint y la configuración de autenticación.
from tests.test_auth import auth_settings, client, db  # noqa: F401
from tests.test_favorites import auth, make_user

LEADS = "/api/v1/advertiser/leads"


@pytest.fixture
def owner(db: Session):  # noqa: F811
    return make_user(db, "anunciante-leads@example.com")


@pytest.fixture
def stranger(db: Session):  # noqa: F811
    return make_user(db, "otro-anunciante@example.com")


def listing(db: Session, owner, title: str) -> Property:  # noqa: F811
    property_ = Property(
        title=title,
        location="Barcelona",
        price=200000,
        bedrooms=2,
        bathrooms=1,
        area=70,
        owner_id=owner.id,
    )
    db.add(property_)
    db.flush()
    return property_


def lead(db: Session, prop: Property, name: str, minutes_ago: int, **extra) -> Lead:  # noqa: F811
    item = Lead(
        property_id=prop.id,
        sender_name=name,
        sender_email=f"{name.lower()}@example.com",
        sender_phone="+34612345678",
        message_type="info_request",
        message="Hola, me interesa el inmueble.",
        created_at=datetime.now(UTC) - timedelta(minutes=minutes_ago),
        **extra,
    )
    db.add(item)
    db.flush()
    return item


@pytest.fixture
def inbox(db: Session, owner, stranger):  # noqa: F811
    piso = listing(db, owner, "Piso en Gràcia")
    casa = listing(db, owner, "Casa en Sarrià")
    ajeno = listing(db, stranger, "Local ajeno")
    return {
        "piso": piso,
        "casa": casa,
        "ana": lead(db, piso, "Ana", 30),
        "berta": lead(db, casa, "Berta", 10),
        "carla": lead(db, piso, "Carla", 5, is_read=True),
        "ajena": lead(db, ajeno, "Dani", 1),
    }


def test_lists_only_my_leads_newest_first(client: TestClient, owner, inbox) -> None:  # noqa: F811
    response = client.get(LEADS, headers=auth(owner))

    assert response.status_code == 200
    body = response.json()
    assert [item["sender_name"] for item in body["items"]] == ["Carla", "Berta", "Ana"]
    assert (body["total"], body["unread_count"], body["page"]) == (3, 2, 1)
    assert body["items"][1]["property_title"] == "Casa en Sarrià"
    assert body["items"][0]["sender_email"] == "carla@example.com"


def test_filters_by_listing_and_unread(client: TestClient, owner, inbox) -> None:  # noqa: F811
    by_listing = client.get(
        LEADS, params={"property_id": inbox["piso"].id}, headers=auth(owner)
    ).json()
    unread = client.get(LEADS, params={"only_unread": True}, headers=auth(owner)).json()

    assert [item["sender_name"] for item in by_listing["items"]] == ["Carla", "Ana"]
    assert by_listing["unread_count"] == 1
    assert [item["sender_name"] for item in unread["items"]] == ["Berta", "Ana"]


def test_paginates(client: TestClient, owner, inbox) -> None:  # noqa: F811
    second = client.get(LEADS, params={"page": 2, "page_size": 2}, headers=auth(owner)).json()

    assert [item["sender_name"] for item in second["items"]] == ["Ana"]
    assert second["total"] == 3


def test_mark_as_read(client: TestClient, db: Session, owner, inbox) -> None:  # noqa: F811
    response = client.patch(f"{LEADS}/{inbox['ana'].id}/read", headers=auth(owner))

    assert response.status_code == 200
    assert response.json()["is_read"] is True
    db.refresh(inbox["ana"])
    assert inbox["ana"].is_read is True
    assert client.get(LEADS, headers=auth(owner)).json()["unread_count"] == 1


def test_cannot_read_leads_of_other_advertisers(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
    owner,
    inbox,
) -> None:
    response = client.patch(f"{LEADS}/{inbox['ajena'].id}/read", headers=auth(owner))

    assert response.status_code == 404
    db.refresh(inbox["ajena"])
    assert inbox["ajena"].is_read is False
    assert client.patch(f"{LEADS}/999999999/read", headers=auth(owner)).status_code == 404


def test_delete_my_lead(client: TestClient, owner, inbox) -> None:  # noqa: F811
    response = client.delete(f"{LEADS}/{inbox['ana'].id}", headers=auth(owner))

    assert response.status_code == 204
    page = client.get(LEADS, headers=auth(owner)).json()
    assert [item["sender_name"] for item in page["items"]] == ["Carla", "Berta"]
    assert (page["total"], page["unread_count"]) == (2, 1)


def test_cannot_delete_leads_of_other_advertisers(
    client: TestClient,  # noqa: F811
    owner,
    inbox,
) -> None:
    response = client.delete(f"{LEADS}/{inbox['ajena'].id}", headers=auth(owner))

    assert response.status_code == 404
    assert client.delete(f"{LEADS}/999999999", headers=auth(owner)).status_code == 404


def test_requires_login(client: TestClient) -> None:  # noqa: F811
    assert client.get(LEADS).status_code == 401
    assert client.patch(f"{LEADS}/1/read").status_code == 401
    assert client.delete(f"{LEADS}/1").status_code == 401


def test_rejects_invalid_pagination(client: TestClient, owner) -> None:  # noqa: F811
    assert client.get(LEADS, params={"page_size": 500}, headers=auth(owner)).status_code == 422
