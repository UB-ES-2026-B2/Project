"""US 1.8.1: CRUD de búsquedas guardadas, validaciones y aislamiento entre usuarios."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.saved_search import SavedSearch

# Reutiliza los fixtures PostgreSQL con savepoint y la configuración de autenticación.
from tests.test_auth import auth_settings, client, db  # noqa: F401
from tests.test_favorites import auth, make_user

SEARCHES = "/api/v1/saved-searches"


@pytest.fixture
def owner(db: Session):  # noqa: F811
    return make_user(db, "busquedas@example.com")


@pytest.fixture
def stranger(db: Session):  # noqa: F811
    return make_user(db, "otra-busqueda@example.com")


def payload(**extra) -> dict:
    return {
        "name": "  Pisos en Gràcia  ",
        "filters": {
            "location_id": 12,
            "operation_type": "rent",
            "property_types": ["flat"],
            "max_price": 1500,
            "min_rooms": 2,
            "sort": "price_asc",
        },
    } | extra


def create(client: TestClient, user, **extra) -> dict:  # noqa: F811
    response = client.post(SEARCHES, json=payload(**extra), headers=auth(user))
    assert response.status_code == 201, response.text
    return response.json()


def test_create_keeps_only_the_filters_with_value(client: TestClient, owner) -> None:  # noqa: F811
    body = create(client, owner)

    assert body["name"] == "Pisos en Gràcia"
    assert body["notifications_enabled"] is True
    assert body["filters"] == {
        "location_id": 12,
        "operation_type": "rent",
        "property_types": ["flat"],
        "max_price": 1500.0,
        "min_rooms": 2,
        "sort": "price_asc",
    }


def test_list_returns_only_mine_newest_first(
    client: TestClient,  # noqa: F811
    owner,
    stranger,
) -> None:
    first = create(client, owner, name="Primera")
    second = create(client, owner, name="Segunda")
    create(client, stranger, name="Ajena")

    response = client.get(SEARCHES, headers=auth(owner))

    assert response.status_code == 200
    assert [item["id"] for item in response.json()["items"]] == [second["id"], first["id"]]


def test_update_name_and_notifications(client: TestClient, owner) -> None:  # noqa: F811
    search = create(client, owner)

    renamed = client.patch(
        f"{SEARCHES}/{search['id']}", json={"name": "Alquiler barato"}, headers=auth(owner)
    ).json()
    muted = client.patch(
        f"{SEARCHES}/{search['id']}", json={"notifications_enabled": False}, headers=auth(owner)
    ).json()

    assert renamed["name"] == "Alquiler barato"
    assert (muted["name"], muted["notifications_enabled"]) == ("Alquiler barato", False)
    assert muted["filters"] == search["filters"]


def test_delete(client: TestClient, db: Session, owner) -> None:  # noqa: F811
    search = create(client, owner)

    response = client.delete(f"{SEARCHES}/{search['id']}", headers=auth(owner))

    assert response.status_code == 204
    assert db.get(SavedSearch, search["id"]) is None
    assert client.delete(f"{SEARCHES}/{search['id']}", headers=auth(owner)).status_code == 404


@pytest.mark.parametrize(
    "extra",
    [
        {"name": "   "},
        {"name": "x" * 81},
        {"filters": {"color": "rojo"}},
        {"filters": {"operation_type": "swap"}},
        {"filters": {"property_types": ["castle"]}},
        {"filters": {"min_rooms": 51}},
        {"filters": {"min_price": 500000, "max_price": 100000}},
        {"filters": {"min_surface": 200, "max_surface": 50}},
    ],
    ids=[
        "blank-name",
        "long-name",
        "unknown-filter",
        "operation",
        "property-type",
        "rooms",
        "price-range",
        "surface-range",
    ],
)
def test_rejects_invalid_data(client: TestClient, owner, extra: dict) -> None:  # noqa: F811
    assert client.post(SEARCHES, json=payload(**extra), headers=auth(owner)).status_code == 422


def test_inverted_range_message(client: TestClient, owner) -> None:  # noqa: F811
    response = client.post(
        SEARCHES,
        json=payload(filters={"min_price": 500000, "max_price": 100000}),
        headers=auth(owner),
    )

    assert response.json() == {"detail": "El precio mínimo no puede ser mayor que el máximo"}


def test_other_users_searches_are_404(client: TestClient, owner, stranger) -> None:  # noqa: F811
    search = create(client, owner)
    url = f"{SEARCHES}/{search['id']}"

    assert client.patch(url, json={"name": "Mía"}, headers=auth(stranger)).status_code == 404
    assert client.delete(url, headers=auth(stranger)).status_code == 404
    assert client.get(SEARCHES, headers=auth(stranger)).json() == {"items": []}


def test_requires_login(client: TestClient) -> None:  # noqa: F811
    assert client.get(SEARCHES).status_code == 401
    assert client.post(SEARCHES, json=payload()).status_code == 401
    assert client.patch(f"{SEARCHES}/1", json={"name": "x"}).status_code == 401
    assert client.delete(f"{SEARCHES}/1").status_code == 401
