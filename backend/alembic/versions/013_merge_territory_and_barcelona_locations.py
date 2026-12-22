"""Fusiona las migraciones de territorios y ubicaciones de Barcelona."""

revision = "013_merge_territory_barcelona_locations"
down_revision = ("012_create_territories", "012_barcelona_locations")
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
