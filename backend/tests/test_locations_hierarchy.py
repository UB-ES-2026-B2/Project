"""US 3.3.1: geocodificación inversa con jerarquía territorial."""

import statistics
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select, text
from sqlalchemy.orm import Session

from app.models.territory import Territory

pytest_plugins = ["tests.test_auth"]

HIERARCHY = "/api/v1/locations/hierarchy"
GRACIA_POINT = {"lat": 41.41, "lng": 2.15}


def get_hierarchy(client: TestClient, **params: object) -> dict:
    response = client.get(HIERARCHY, params={**GRACIA_POINT, **params})
    assert response.status_code == 200
    return response.json()


def test_gracia_returns_the_full_hierarchy_in_order(client: TestClient) -> None:
    body = get_hierarchy(client)

    assert body == {
        "breadcrumbs": [
            {"level": "region", "name": "Cataluña", "bbox": [0.15, 40.52, 3.33, 42.86]},
            {"level": "province", "name": "Barcelona", "bbox": [1.6, 41.19, 2.78, 42.31]},
            {
                "level": "municipality",
                "name": "Barcelona",
                "bbox": [2.06, 41.31, 2.22, 41.46],
            },
            {"level": "neighborhood", "name": "Gràcia", "bbox": [2.14, 41.4, 2.16, 41.42]},
        ]
    }


def test_barcelona_outside_seeded_neighborhoods_returns_three_levels(
    client: TestClient,
) -> None:
    breadcrumbs = get_hierarchy(client, lat=41.43, lng=2.19)["breadcrumbs"]

    assert [item["level"] for item in breadcrumbs] == [
        "region",
        "province",
        "municipality",
    ]


@pytest.mark.parametrize(
    ("lat", "lng"), [(40.0, 3.5), (0.0, 0.0), (48.85, 2.35)], ids=["sea", "equator", "outside"]
)
def test_points_without_a_seeded_territory_return_empty(
    client: TestClient, lat: float, lng: float
) -> None:
    assert get_hierarchy(client, lat=lat, lng=lng) == {"breadcrumbs": []}


@pytest.mark.parametrize(
    ("zoom", "levels"),
    [
        (0, ["region"]),
        (6, ["region"]),
        (7, ["region", "province"]),
        (9, ["region", "province"]),
        (10, ["region", "province", "municipality"]),
        (12, ["region", "province", "municipality"]),
        (13, ["region", "province", "municipality", "neighborhood"]),
        (22, ["region", "province", "municipality", "neighborhood"]),
        (None, ["region", "province", "municipality", "neighborhood"]),
    ],
)
def test_zoom_limits_hierarchy_detail(
    client: TestClient, zoom: int | None, levels: list[str]
) -> None:
    params = {} if zoom is None else {"zoom": zoom}

    assert [item["level"] for item in get_hierarchy(client, **params)["breadcrumbs"]] == levels


def test_overlapping_territories_choose_the_smallest_bbox(client: TestClient, db: Session) -> None:
    municipality_id = db.scalar(
        select(Territory.id).where(Territory.level == "municipality", Territory.name == "Barcelona")
    )
    db.add(
        Territory(
            level="neighborhood",
            name="Gràcia delimitación precisa",
            parent_id=municipality_id,
            min_lng=2.149,
            min_lat=41.409,
            max_lng=2.151,
            max_lat=41.411,
        )
    )
    db.flush()

    breadcrumbs = get_hierarchy(client)["breadcrumbs"]

    assert breadcrumbs[-1] == {
        "level": "neighborhood",
        "name": "Gràcia delimitación precisa",
        "bbox": [2.149, 41.409, 2.151, 41.411],
    }


@pytest.mark.parametrize(
    "params",
    [
        {"lng": 2.15},
        {"lat": 41.41},
        {"lat": 91},
        {"lng": 181},
        {"zoom": 23},
        {"lat": "abc"},
    ],
    ids=[
        "missing-lat",
        "missing-lng",
        "lat-out-of-range",
        "lng-out-of-range",
        "zoom-out-of-range",
        "bad-lat",
    ],
)
def test_invalid_query_parameters_return_422(client: TestClient, params: dict) -> None:
    response = client.get(HIERARCHY, params=params)

    assert response.status_code == 422


def test_hierarchy_latency_under_50_ms_with_2000_extra_territories(
    client: TestClient, db: Session
) -> None:
    rows = [
        {
            "level": "neighborhood",
            "name": f"Barrio de prueba {index}",
            "min_lng": 2.10,
            "min_lat": 41.35,
            "max_lng": 2.20,
            "max_lat": 41.45,
        }
        for index in range(2000)
    ]
    db.execute(insert(Territory), rows)
    db.execute(text("ANALYZE territories"))
    get_hierarchy(client)  # Calienta el endpoint y la consulta.

    timings = []
    for _ in range(20):
        start = time.perf_counter()
        get_hierarchy(client)
        timings.append((time.perf_counter() - start) * 1000)

    median_ms = statistics.median(timings)
    assert median_ms < 50, f"mediana {median_ms:.1f} ms, máximo {max(timings):.1f} ms"
