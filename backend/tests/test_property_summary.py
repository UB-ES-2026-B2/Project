"""US 3.4.1: resumen ligero de un inmueble para el mapa."""

import statistics
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.property import Property
from app.models.property_image import PropertyImage

pytest_plugins = ["tests.test_auth"]

PROPERTIES = "/api/v1/properties"
SUMMARY_KEYS = {
    "id",
    "title",
    "price",
    "currency",
    "surface_m2",
    "rooms",
    "bathrooms",
    "thumbnail_url",
    "is_active",
}


def make_property(db: Session, **extra: object) -> Property:
    values = {
        "title": "Ático con terraza",
        "location": "Gràcia, Barcelona",
        "price": 420000.50,
        "bedrooms": 3,
        "bathrooms": 2,
        "area": 110,
        "image_url": "https://example.com/portada.jpg",
    } | extra
    property_ = Property(**values)
    db.add(property_)
    db.flush()
    return property_


def summary(client: TestClient, property_id: int) -> dict:
    response = client.get(f"{PROPERTIES}/{property_id}/summary")
    assert response.status_code == 200
    return response.json()


def test_summary_returns_only_contract_fields(client: TestClient, db: Session) -> None:
    property_ = make_property(db)

    body = summary(client, property_.id)

    assert set(body) == SUMMARY_KEYS
    assert body == {
        "id": property_.id,
        "title": "Ático con terraza",
        "price": 420000.5,
        "currency": "EUR",
        "surface_m2": 110,
        "rooms": 3,
        "bathrooms": 2,
        "thumbnail_url": "https://example.com/portada.jpg",
        "is_active": True,
    }
    assert type(body["price"]) is float


def test_summary_uses_first_photo_by_position_then_id(client: TestClient, db: Session) -> None:
    property_ = make_property(db)
    first = PropertyImage(property_id=property_.id, url="https://example.com/first.jpg", position=0)
    db.add_all(
        [
            PropertyImage(
                property_id=property_.id, url="https://example.com/later.jpg", position=1
            ),
            first,
            PropertyImage(property_id=property_.id, url="https://example.com/tied.jpg", position=0),
        ]
    )
    db.flush()

    assert summary(client, property_.id)["thumbnail_url"] == first.url


def test_summary_without_photos_uses_card_image_or_null(client: TestClient, db: Session) -> None:
    with_image = make_property(db)
    without_image = make_property(db, image_url=None)

    assert summary(client, with_image.id)["thumbnail_url"] == "https://example.com/portada.jpg"
    assert summary(client, without_image.id)["thumbnail_url"] is None


def test_summary_inactive_property_returns_200(client: TestClient, db: Session) -> None:
    property_ = make_property(db, is_active=False)

    assert summary(client, property_.id)["is_active"] is False


def test_summary_unknown_property_is_404(client: TestClient) -> None:
    response = client.get(f"{PROPERTIES}/999999999/summary")

    assert response.status_code == 404
    assert response.json() == {"detail": "El inmueble no existe"}


@pytest.mark.parametrize("bad_id", ["0", "-1", "abc", "99999999999"])
def test_summary_invalid_id_is_422(client: TestClient, bad_id: str) -> None:
    assert client.get(f"{PROPERTIES}/{bad_id}/summary").status_code == 422


def test_summary_latency_under_40_ms(client: TestClient, db: Session) -> None:
    property_ = make_property(db)
    db.add(PropertyImage(property_id=property_.id, url="https://example.com/photo.jpg"))
    db.flush()
    for _ in range(3):
        summary(client, property_.id)

    timings = []
    for _ in range(20):
        start = time.perf_counter()
        summary(client, property_.id)
        timings.append((time.perf_counter() - start) * 1000)

    median = statistics.median(timings)
    assert median < 40, f"mediana {median:.1f} ms, máximo {max(timings):.1f} ms"
