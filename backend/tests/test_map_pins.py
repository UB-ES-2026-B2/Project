"""US 3.1.1: pines GeoJSON y coordenadas de los anuncios."""

from statistics import median
from time import perf_counter

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.property import Property
from app.models.property_image import PropertyImage
from tests.test_auth import auth_settings, client, db  # noqa: F401
from tests.test_publish_property import PROPERTIES, auth, make_area, make_user, valid_payload

MAP_PINS = f"{PROPERTIES}/map-pins"
BOUNDS = {"min_lat": 10.0, "max_lat": 11.0, "min_lng": 12.0, "max_lng": 13.0}
PROPERTY_VALUES = {
    "title": "Piso de prueba",
    "location": "Zona de prueba",
    "price": 250000.50,
    "bedrooms": 2,
    "bathrooms": 1,
    "area": 70,
    "latitude": 10.25,
    "longitude": 12.75,
}


def make_property(session: Session, **overrides: object) -> Property:
    listing = Property(**(PROPERTY_VALUES | overrides))
    session.add(listing)
    session.flush()
    return listing


def get_pins(test_client: TestClient, **params: float) -> dict:
    response = test_client.get(MAP_PINS, params=BOUNDS | params)
    assert response.status_code == 200
    return response.json()


def test_returns_geojson_with_longitude_first(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
) -> None:
    listing = make_property(db)
    expected = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [12.75, 10.25]},
                "properties": {
                    "id": listing.id,
                    "price": 250000.50,
                    "title": listing.title,
                    "thumbnail_url": None,
                },
            }
        ],
    }
    assert get_pins(client) == expected
    assert get_pins(client, zoom=0) == get_pins(client, zoom=22) == expected


def test_includes_edges_and_excludes_inactive_or_unlocated_properties(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
) -> None:
    southwest = make_property(db, latitude=10.0, longitude=12.0)
    northeast = make_property(db, latitude=11.0, longitude=13.0)
    make_property(db, latitude=9.999)
    make_property(db, longitude=13.001)
    make_property(db, is_active=False)
    make_property(db, latitude=None)
    make_property(db, longitude=None)
    make_property(db, latitude=None, longitude=None)

    assert [feature["properties"]["id"] for feature in get_pins(client)["features"]] == [
        southwest.id,
        northeast.id,
    ]
    exact_bounds = get_pins(client, max_lat=10.0, max_lng=12.0)["features"]
    assert [feature["properties"]["id"] for feature in exact_bounds] == [southwest.id]


def test_picks_first_photo_then_falls_back_to_image_url(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
) -> None:
    fallback = "https://example.com/fallback.jpg"
    cover = "https://example.com/cover.jpg"
    with_photos = make_property(db, image_url=fallback)
    with_fallback = make_property(db, image_url=fallback)
    without_photos = make_property(db)
    db.add_all(
        [
            PropertyImage(
                property_id=with_photos.id, url="https://example.com/last.jpg", position=5
            ),
            PropertyImage(property_id=with_photos.id, url=cover, position=1),
            PropertyImage(
                property_id=with_photos.id, url="https://example.com/tie.jpg", position=1
            ),
        ]
    )
    db.flush()

    assert {
        feature["properties"]["id"]: feature["properties"]["thumbnail_url"]
        for feature in get_pins(client)["features"]
    } == {with_photos.id: cover, with_fallback.id: fallback, without_photos.id: None}


def test_filters_pins_by_catalog_filters(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
) -> None:
    matching = make_property(
        db,
        operation_type="sale",
        property_type="flat",
        price=250000,
        bedrooms=2,
        area=70,
    )
    make_property(
        db,
        title="Casa de alquiler",
        operation_type="rent",
        property_type="house",
        price=400000,
        bedrooms=3,
        area=100,
    )

    features = get_pins(
        client,
        operation_type="sale",
        property_types="flat",
        min_price=200000,
        max_price=300000,
        min_rooms=2,
        min_surface=60,
        max_surface=80,
    )["features"]

    assert [feature["properties"]["id"] for feature in features] == [matching.id]


def test_filters_pins_by_location_and_rejects_inverted_ranges(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
) -> None:
    city, neighborhood = make_area(db)
    matching = make_property(db, neighborhood_id=neighborhood.id)
    make_property(db, title="Fuera de la ciudad", neighborhood_id=None)

    features = get_pins(client, location_id=city.id)["features"]
    assert [feature["properties"]["id"] for feature in features] == [matching.id]
    assert (
        client.get(
            MAP_PINS,
            params=BOUNDS | {"min_price": 300000, "max_price": 200000},
        ).status_code
        == 422
    )


def test_requires_all_four_bounds(client: TestClient) -> None:  # noqa: F811
    params = {name: value for name, value in BOUNDS.items() if name != "min_lat"}
    response = client.get(MAP_PINS, params=params)

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["query", "min_lat"]


@pytest.mark.parametrize(
    ("overrides", "detail"),
    [
        ({"max_lat": 91.0}, "Las latitudes deben estar entre -90 y 90 grados"),
        ({"max_lng": 181.0}, "Las longitudes deben estar entre -180 y 180 grados"),
        ({"min_lat": 12.0}, "La latitud mínima no puede ser mayor que la máxima"),
        ({"min_lng": 14.0}, "La longitud mínima no puede ser mayor que la máxima"),
        ({"min_lat": "NaN"}, "Las latitudes deben estar entre -90 y 90 grados"),
        ({"min_lng": "-inf"}, "Las longitudes deben estar entre -180 y 180 grados"),
    ],
)
def test_rejects_invalid_bounds(
    client: TestClient,  # noqa: F811
    overrides: dict[str, float | str],
    detail: str,
) -> None:
    response = client.get(MAP_PINS, params=BOUNDS | overrides)
    assert response.status_code == 422
    assert response.json()["detail"] == detail


@pytest.mark.parametrize("zoom", [-1, 23, 1.5])
def test_rejects_invalid_zoom(client: TestClient, zoom: float) -> None:  # noqa: F811
    response = client.get(MAP_PINS, params=BOUNDS | {"zoom": zoom})
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["query", "zoom"]


def test_limits_results_by_id_and_median_latency_is_under_100_ms(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
) -> None:
    inside_ids = db.scalars(insert(Property).returning(Property.id), [PROPERTY_VALUES] * 600).all()
    db.execute(insert(Property), [PROPERTY_VALUES | {"latitude": 9.0}] * 1400)
    db.execute(text("ANALYZE properties"))
    expected_ids = sorted(inside_ids)[:500]
    assert len(expected_ids) == 500
    get_pins(client)  # Calentamiento antes de medir.

    timings = []
    for _ in range(10):
        start = perf_counter()
        body = get_pins(client)
        timings.append((perf_counter() - start) * 1000)
        assert [feature["properties"]["id"] for feature in body["features"]] == expected_ids

    median_ms = median(timings)
    assert median_ms < 100, f"mediana {median_ms:.1f} ms, máximo {max(timings):.1f} ms"


@pytest.mark.parametrize(("coordinate", "value"), [("latitude", 91.0), ("longitude", 181.0)])
def test_database_rejects_out_of_range_coordinates(
    db: Session,  # noqa: F811
    coordinate: str,
    value: float,
) -> None:
    with pytest.raises(IntegrityError) as exc, db.begin_nested():
        make_property(db, **{coordinate: value})
    assert exc.value.orig.diag.constraint_name == f"ck_properties_{coordinate}"


def test_publish_and_edit_coordinates_update_the_pin(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
) -> None:
    _, neighborhood = make_area(db)
    headers = auth(make_user(db))
    payload = valid_payload(neighborhood.id)
    incomplete = client.post(PROPERTIES, json=payload | {"latitude": 10.25}, headers=headers)
    assert incomplete.status_code == 422
    response = client.post(
        PROPERTIES, json=payload | {"latitude": 10.25, "longitude": 12.75}, headers=headers
    )
    assert response.status_code == 201
    listing_id = response.json()["id"]
    url = f"{PROPERTIES}/{listing_id}"

    assert client.patch(url, json={"title": "Piso actualizado"}, headers=headers).status_code == 200
    feature = get_pins(client)["features"][0]
    assert feature["properties"]["id"] == listing_id
    assert feature["geometry"]["coordinates"] == [12.75, 10.25]

    for coordinates in ({"longitude": 12.5}, {"latitude": 91, "longitude": 12.5}):
        assert client.patch(url, json=coordinates, headers=headers).status_code == 422

    moved = client.patch(url, json={"latitude": 10.5, "longitude": 12.5}, headers=headers)
    assert moved.status_code == 200
    assert get_pins(client)["features"][0]["geometry"]["coordinates"] == [12.5, 10.5]

    cleared = client.patch(url, json={"latitude": None, "longitude": None}, headers=headers)
    assert cleared.status_code == 200
    assert get_pins(client) == {"type": "FeatureCollection", "features": []}
