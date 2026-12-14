from sqlalchemy import CheckConstraint, Double, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Territory(Base):
    """Territorio con límites geográficos usados por la jerarquía del mapa."""

    __tablename__ = "territories"
    __table_args__ = (
        CheckConstraint(
            "level IN ('region', 'province', 'municipality', 'neighborhood')",
            name="ck_territories_level",
        ),
        Index("ix_territories_bbox", "min_lat", "max_lat", "min_lng", "max_lng"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    level: Mapped[str] = mapped_column(String(20), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    parent_id: Mapped[int | None] = mapped_column(
        ForeignKey("territories.id", ondelete="CASCADE"), nullable=True, index=True
    )
    min_lng: Mapped[float] = mapped_column(Double, nullable=False)
    min_lat: Mapped[float] = mapped_column(Double, nullable=False)
    max_lng: Mapped[float] = mapped_column(Double, nullable=False)
    max_lat: Mapped[float] = mapped_column(Double, nullable=False)
