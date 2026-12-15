"""solicitudes de contacto con el anunciante (US 2.1)"""

import sqlalchemy as sa

from alembic import op

revision = "008_create_leads"
down_revision = "007_property_detail_images"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "leads",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "property_id",
            sa.Integer(),
            sa.ForeignKey("properties.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("sender_name", sa.String(length=80), nullable=False),
        sa.Column("sender_email", sa.String(length=254), nullable=False),
        sa.Column("sender_phone", sa.String(length=20), nullable=False),
        sa.Column("message_type", sa.String(length=20), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("is_read", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "message_type IN ('visit_request', 'info_request', 'other')",
            name="ck_leads_message_type",
        ),
    )
    op.create_index(
        "ix_leads_property_created_at",
        "leads",
        ["property_id", sa.text("created_at DESC")],
    )


def downgrade() -> None:
    op.drop_index("ix_leads_property_created_at", table_name="leads")
    op.drop_table("leads")
