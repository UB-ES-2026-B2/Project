from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Double,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    func,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.property_image import PropertyImage


class Property(Base):
    """Inmueble mostrado en el catálogo inicial."""

    __tablename__ = "properties"
    __table_args__ = (
        CheckConstraint("latitude BETWEEN -90 AND 90", name="ck_properties_latitude"),
        CheckConstraint("longitude BETWEEN -180 AND 180", name="ck_properties_longitude"),
        Index("idx_properties_coords", "latitude", "longitude"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    operation_type: Mapped[str | None] = mapped_column(String(10), nullable=True)
    property_type: Mapped[str | None] = mapped_column(String(20), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    address: Mapped[str | None] = mapped_column(String(160), nullable=True)
    title: Mapped[str] = mapped_column(String(120))
    location: Mapped[str] = mapped_column(String(160))
    latitude: Mapped[float | None] = mapped_column(Double, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Double, nullable=True)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    previous_price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    bedrooms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    bathrooms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    floor: Mapped[str | None] = mapped_column(String(20), nullable=True)
    parking_spaces: Mapped[int | None] = mapped_column(Integer, nullable=True)
    garage_level: Mapped[str | None] = mapped_column(String(20), nullable=True)
    area: Mapped[int] = mapped_column(Integer)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # Un anuncio desactivado no sale en el catálogo, pero su ficha sigue respondiendo.
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    # barrio y codigo postal para filtrar por location_id (US 1.3.1)
    neighborhood_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), nullable=True, index=True
    )
    postal_code_id: Mapped[int | None] = mapped_column(
        ForeignKey("locations.id", ondelete="SET NULL"), nullable=True, index=True
    )
    images: Mapped[list[PropertyImage]] = relationship(
        order_by=(PropertyImage.position, PropertyImage.id),
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
