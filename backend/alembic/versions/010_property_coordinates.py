"""Añade coordenadas a los inmuebles para los pines del mapa (US 3.1.1)."""

import sqlalchemy as sa

from alembic import op

revision = "010_property_coordinates"
down_revision = "009_create_saved_searches"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("properties", sa.Column("latitude", sa.Double(), nullable=True))
    op.add_column("properties", sa.Column("longitude", sa.Double(), nullable=True))
    op.create_check_constraint(
        "ck_properties_latitude", "properties", "latitude BETWEEN -90 AND 90"
    )
    op.create_check_constraint(
        "ck_properties_longitude", "properties", "longitude BETWEEN -180 AND 180"
    )
    op.create_index("idx_properties_coords", "properties", ["latitude", "longitude"])

    # Coordenadas aproximadas de los tres anuncios de ejemplo de la revisión 001.
    op.execute(
        """
        UPDATE properties AS property
        SET latitude = seed.latitude, longitude = seed.longitude
        FROM (VALUES
            ('L''Eixample, Barcelona', 'Piso luminoso con balcón', 41.3917, 2.1631),
            ('Gràcia, Barcelona', 'Ático reformado con terraza', 41.4037, 2.1564),
            ('Sants, Barcelona', 'Vivienda familiar exterior', 41.3755, 2.1380)
        ) AS seed(location, title, latitude, longitude)
        WHERE property.location = seed.location
          AND property.title = seed.title
          AND property.owner_id IS NULL
        """
    )


def downgrade() -> None:
    op.drop_index("idx_properties_coords", table_name="properties")
    op.drop_constraint("ck_properties_longitude", "properties", type_="check")
    op.drop_constraint("ck_properties_latitude", "properties", type_="check")
    op.drop_column("properties", "longitude")
    op.drop_column("properties", "latitude")
