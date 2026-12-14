"""Crea territorios y datos semilla aproximados para la demo (US 3.3.1)."""

import sqlalchemy as sa

from alembic import op

revision = "012_create_territories"
down_revision = "011_merge_property_attrs_coords"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "territories",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("level", sa.String(length=20), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("parent_id", sa.Integer(), nullable=True),
        sa.Column("min_lng", sa.Double(), nullable=False),
        sa.Column("min_lat", sa.Double(), nullable=False),
        sa.Column("max_lng", sa.Double(), nullable=False),
        sa.Column("max_lat", sa.Double(), nullable=False),
        sa.CheckConstraint(
            "level IN ('region', 'province', 'municipality', 'neighborhood')",
            name="ck_territories_level",
        ),
        sa.ForeignKeyConstraint(["parent_id"], ["territories.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_territories_parent_id", "territories", ["parent_id"])
    op.create_index(
        "ix_territories_bbox",
        "territories",
        ["min_lat", "max_lat", "min_lng", "max_lng"],
    )

    territories = sa.table(
        "territories",
        sa.column("id", sa.Integer()),
        sa.column("level", sa.String()),
        sa.column("name", sa.String()),
        sa.column("parent_id", sa.Integer()),
        sa.column("min_lng", sa.Double()),
        sa.column("min_lat", sa.Double()),
        sa.column("max_lng", sa.Double()),
        sa.column("max_lat", sa.Double()),
    )

    # Datos de ejemplo y bbox aproximados para la demo; no representan límites oficiales.
    region_id = (
        op.get_bind()
        .execute(
            territories.insert()
            .values(
                level="region",
                name="Cataluña",
                min_lng=0.15,
                min_lat=40.52,
                max_lng=3.33,
                max_lat=42.86,
            )
            .returning(territories.c.id)
        )
        .scalar_one()
    )
    province_id = (
        op.get_bind()
        .execute(
            territories.insert()
            .values(
                level="province",
                name="Barcelona",
                parent_id=region_id,
                min_lng=1.60,
                min_lat=41.19,
                max_lng=2.78,
                max_lat=42.31,
            )
            .returning(territories.c.id)
        )
        .scalar_one()
    )
    municipality_id = (
        op.get_bind()
        .execute(
            territories.insert()
            .values(
                level="municipality",
                name="Barcelona",
                parent_id=province_id,
                min_lng=2.06,
                min_lat=41.31,
                max_lng=2.22,
                max_lat=41.46,
            )
            .returning(territories.c.id)
        )
        .scalar_one()
    )
    op.get_bind().execute(
        territories.insert(),
        [
            {
                "level": "neighborhood",
                "name": "Gràcia",
                "parent_id": municipality_id,
                "min_lng": 2.14,
                "min_lat": 41.40,
                "max_lng": 2.16,
                "max_lat": 41.42,
            },
            {
                "level": "neighborhood",
                "name": "L'Eixample",
                "parent_id": municipality_id,
                "min_lng": 2.15,
                "min_lat": 41.38,
                "max_lng": 2.18,
                "max_lat": 41.40,
            },
            {
                "level": "neighborhood",
                "name": "Sants",
                "parent_id": municipality_id,
                "min_lng": 2.12,
                "min_lat": 41.36,
                "max_lng": 2.15,
                "max_lat": 41.39,
            },
        ],
    )


def downgrade() -> None:
    op.drop_index("ix_territories_bbox", table_name="territories")
    op.drop_index("ix_territories_parent_id", table_name="territories")
    op.drop_table("territories")
