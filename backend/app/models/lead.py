from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Lead(Base):
    """Solicitud de contacto o visita enviada desde la ficha de un inmueble (US 2.1)."""

    __tablename__ = "leads"
    # El anunciante ve sus solicitudes por anuncio, de la más reciente a la más antigua (US 2.2).
    __table_args__ = (
        Index("ix_leads_property_created_at", "property_id", text("created_at DESC")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"))
    sender_name: Mapped[str] = mapped_column(String(80))
    sender_email: Mapped[str] = mapped_column(String(254))
    sender_phone: Mapped[str] = mapped_column(String(20))
    message_type: Mapped[str] = mapped_column(String(20))
    message: Mapped[str] = mapped_column(Text)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
