"""US 3.2.1: filtro de Bounding Box para el catálogo."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.property import Property

pytest_plugins = ["tests.test_auth"]

PROPERTIES = "/api/v1/properties"
BBOX = "10,9,11,11"


def make_property(db: Session, **overrides: object) -> Property:
    values = {
        "title": "Piso de prueba",
        "location": "Zona de prueba",
        "price": 250000,
        "bedrooms": 2,
        "bathrooms": 1,
        "area": 70,
        "property_type": "flat",
        "operation_type": "sale",
        "latitude": 10.0,
        "longitude": 10.0,
    } | overrides
    property_ = Property(**values)
    db.add(property_)
    db.flush()
    return property_


def listed(client: TestClient, **params: object) -> dict:
    response = client.get(PROPERTIES, params={"limit": 50, **params})
    assert response.status_code == 200
    return response.json()


def test_bbox_is_optional_and_includes_exact_edges(client: TestClient, db: Session) -> None:
    inside = make_property(db, title="Dentro", latitude=9.0, longitude=10.0)
    northeast = make_property(db, title="Borde noreste", latitude=11.0, longitude=11.0)
    outside = make_property(db, title="Fuera", latitude=11.001, longitude=10.5)
    inactive = make_property(db, title="Inactivo", is_active=False)
    unlocated = make_property(db, title="Sin coordenadas", latitude=None, longitude=None)

    without_bbox = listed(client)
    filtered = listed(client, bbox=BBOX)
    created_ids = {inside.id, northeast.id, outside.id, inactive.id, unlocated.id}

    assert {item["id"] for item in without_bbox["items"]} & created_ids == {
        inside.id,
        northeast.id,
        outside.id,
        unlocated.id,
    }
    assert {item["id"] for item in filtered["items"]} & created_ids == {
        inside.id,
        northeast.id,
    }
    assert filtered["total"] == 2


def test_bbox_combines_catalog_filters_and_paginates_consistently(
    client: TestClient, db: Session
) -> None:
    piso = make_property(
        db, title="Piso venta", price=250000, area=80, bedrooms=3, property_type="flat"
    )
    casa = make_property(
        db,
        title="Casa venta",
        price=300000,
        area=100,
        bedrooms=4,
        property_type="house",
    )
    make_property(
        db,
        title="Piso alquiler",
        price=220000,
        area=90,
        bedrooms=3,
        operation_type="rent",
    )
    make_property(
        db,
        title="Garaje venta",
        price=150000,
        area=40,
        bedrooms=1,
        property_type="garage",
    )
    make_property(
        db,
        title="Piso lejano",
        price=260000,
        area=80,
        bedrooms=3,
        longitude=11.1,
    )

    filters = {
        "bbox": BBOX,
        "min_price": 200000,
        "max_price": 320000,
        "property_types": ["flat", "house"],
        "operation_type": "sale",
        "min_surface": 70,
        "max_surface": 110,
        "min_rooms": 3,
    }
    first_page = listed(client, **filters, page=1, limit=1)
    second_page = listed(client, **filters, page=2, limit=1)
    expected_ids = {piso.id, casa.id}

    assert first_page["total"] == second_page["total"] == len(expected_ids)
    assert first_page["page"] == 1 and first_page["limit"] == 1
    assert second_page["page"] == 2 and second_page["limit"] == 1
    assert {first_page["items"][0]["id"], second_page["items"][0]["id"]} == expected_ids


def test_bbox_crossing_longitude_zero(client: TestClient, db: Session) -> None:
    west = make_property(db, title="Oeste", longitude=-0.5)
    center = make_property(db, title="Centro", longitude=0.0)
    east = make_property(db, title="Este", longitude=0.5)
    outside = make_property(db, title="Más al este", longitude=1.1)

    body = listed(client, bbox="-1,9,1,11")
    returned_ids = {item["id"] for item in body["items"]}

    assert returned_ids & {west.id, center.id, east.id, outside.id} == {
        west.id,
        center.id,
        east.id,
    }


@pytest.mark.parametrize(
    "bbox",
    [
        "10,91,11,92",
        "10,-92,11,-91",
        "181,9,182,11",
        "10,11,11,9",
        "11,9,10,11",
        "10,9,11",
        "10,9,11,10,12",
        "10,abc,11,11",
        "",
        "10,nan,11,11",
        "-inf,9,11,11",
    ],
)
def test_invalid_bbox_returns_422(client: TestClient, bbox: str) -> None:
    response = client.get(PROPERTIES, params={"bbox": bbox})

    assert response.status_code == 422
