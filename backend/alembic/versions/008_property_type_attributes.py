"""añade atributos específicos por tipología de inmueble"""

import sqlalchemy as sa

from alembic import op

revision = "008_property_type_attributes"
down_revision = "007_property_detail_images"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column("properties", "bedrooms", existing_type=sa.Integer(), nullable=True)
    op.alter_column("properties", "bathrooms", existing_type=sa.Integer(), nullable=True)
    op.add_column("properties", sa.Column("floor", sa.String(length=20), nullable=True))
    op.add_column("properties", sa.Column("parking_spaces", sa.Integer(), nullable=True))
    op.add_column("properties", sa.Column("garage_level", sa.String(length=20), nullable=True))
    op.create_check_constraint(
        "ck_properties_floor",
        "properties",
        "floor IS NULL OR floor IN ('ground', '1', '2', 'attic')",
    )
    op.create_check_constraint(
        "ck_properties_parking_spaces",
        "properties",
        "parking_spaces IS NULL OR parking_spaces BETWEEN 1 AND 50",
    )
    op.create_check_constraint(
        "ck_properties_garage_level",
        "properties",
        "garage_level IS NULL OR garage_level IN ('basement_1', 'street')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_properties_garage_level", "properties", type_="check")
    op.drop_constraint("ck_properties_parking_spaces", "properties", type_="check")
    op.drop_constraint("ck_properties_floor", "properties", type_="check")
    op.drop_column("properties", "garage_level")
    op.drop_column("properties", "parking_spaces")
    op.drop_column("properties", "floor")
    op.execute("UPDATE properties SET bedrooms = 0 WHERE bedrooms IS NULL")
    op.execute("UPDATE properties SET bathrooms = 0 WHERE bathrooms IS NULL")
    op.alter_column("properties", "bathrooms", existing_type=sa.Integer(), nullable=False)
    op.alter_column("properties", "bedrooms", existing_type=sa.Integer(), nullable=False)
