"""Añade los diez distritos y códigos postales de Barcelona al buscador."""

import sqlalchemy as sa

from alembic import op

revision = "012_barcelona_locations"
down_revision = "011_merge_property_attrs_coords"
branch_labels = None
depends_on = None

DISTRICTS = (
    "Ciutat Vella",
    "L'Eixample",
    "Sants-Montjuïc",
    "Les Corts",
    "Sarrià-Sant Gervasi",
    "Gràcia",
    "Horta-Guinardó",
    "Nou Barris",
    "Sant Andreu",
    "Sant Martí",
)
POSTAL_CODES = tuple(f"080{number:02d}" for number in range(1, 43))


def upgrade() -> None:
    op.drop_constraint("ck_locations_type", "locations", type_="check")
    op.create_check_constraint(
        "ck_locations_type",
        "locations",
        "type IN ('city', 'district', 'neighborhood', 'postal_code')",
    )

    conn = op.get_bind()
    city_id = conn.execute(
        sa.text("SELECT id FROM locations WHERE name = 'Barcelona' AND type = 'city'")
    ).scalar_one()

    conn.execute(
        sa.text(
            "UPDATE locations SET type = 'district' "
            "WHERE type = 'neighborhood' AND name IN ('L''Eixample', 'Gràcia')"
        )
    )
    for district in DISTRICTS:
        exists = conn.execute(
            sa.text("SELECT id FROM locations WHERE type = 'district' AND name = :name"),
            {"name": district},
        ).scalar_one_or_none()
        if exists is None:
            conn.execute(
                sa.text(
                    "INSERT INTO locations (name, type, parent_id) "
                    "VALUES (:name, 'district', :parent_id)"
                ),
                {"name": district, "parent_id": city_id},
            )

    for postal_code in POSTAL_CODES:
        exists = conn.execute(
            sa.text("SELECT id FROM locations WHERE type = 'postal_code' AND name = :name"),
            {"name": postal_code},
        ).scalar_one_or_none()
        if exists is None:
            conn.execute(
                sa.text(
                    "INSERT INTO locations (name, type, parent_id) "
                    "VALUES (:name, 'postal_code', :parent_id)"
                ),
                {"name": postal_code, "parent_id": city_id},
            )


def downgrade() -> None:
    conn = op.get_bind()
    city_id = conn.execute(
        sa.text("SELECT id FROM locations WHERE name = 'Barcelona' AND type = 'city'")
    ).scalar_one()
    conn.execute(
        sa.text(
            "DELETE FROM locations WHERE type = 'postal_code' AND parent_id = :parent_id "
            "AND name NOT IN ('08008', '08012', '08014')"
        ),
        {"parent_id": city_id},
    )
    conn.execute(
        sa.text(
            "DELETE FROM locations WHERE type = 'district' AND parent_id = :parent_id "
            "AND name NOT IN ('L''Eixample', 'Gràcia')"
        ),
        {"parent_id": city_id},
    )
    conn.execute(
        sa.text(
            "UPDATE locations SET type = 'neighborhood' "
            "WHERE type = 'district' AND name IN ('L''Eixample', 'Gràcia')"
        )
    )
    op.drop_constraint("ck_locations_type", "locations", type_="check")
    op.create_check_constraint(
        "ck_locations_type", "locations", "type IN ('city', 'neighborhood', 'postal_code')"
    )
