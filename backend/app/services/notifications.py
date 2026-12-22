"""Correos de aviso: nuevo interesado (US 2.1.3) y novedades de búsquedas guardadas (US 1.8.3).

Aquí solo se decide a quién se escribe y qué se le dice. El envío lo hace
app.services.mail en segundo plano, cuando la petición ya ha respondido.
"""

from decimal import Decimal
from typing import Any

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.lead import Lead
from app.models.property import Property
from app.models.saved_search import SavedSearch
from app.models.user import User
from app.services.catalog import catalog_filters
from app.services.mail import Email

MESSAGE_TYPES = {
    "visit_request": "quiere visitar el inmueble",
    "info_request": "pide más información",
    "other": "te ha escrito",
}
# Los filtros guardados que también son filtros del catálogo; `location` y `sort` no filtran.
MATCH_FILTERS = (
    "location_id",
    "operation_type",
    "property_types",
    "min_price",
    "max_price",
    "min_rooms",
    "min_surface",
    "max_surface",
)


def property_url(base_url: str, property_id: int) -> str:
    return f"{base_url.rstrip('/')}/inmueble/{property_id}"


def euros(price: Decimal | float | None) -> str:
    if price is None:
        return "precio a consultar"
    return f"{price:,.0f} €".replace(",", ".")


def lead_email(property_: Property, owner: User, lead: Lead, base_url: str) -> Email:
    """Aviso al anunciante de que alguien le ha escrito; si responde, le contesta al interesado."""
    greeting = f"Hola {owner.full_name}," if owner.full_name else "Hola,"
    action = MESSAGE_TYPES.get(lead.message_type, MESSAGE_TYPES["other"])
    text = (
        f"{greeting}\n\n"
        f"{lead.sender_name} {action} sobre tu anuncio «{property_.title}».\n\n"
        f"Mensaje:\n{lead.message}\n\n"
        f"Correo: {lead.sender_email}\n"
        f"Teléfono: {lead.sender_phone}\n\n"
        f"Puedes responder a este correo para contestarle directamente.\n"
        f"Ver el anuncio: {property_url(base_url, property_.id)}\n\n"
        "Llar"
    )
    return Email(
        to=owner.email,
        subject=f"Nuevo interesado en «{property_.title}»",
        text=text,
        reply_to=lead.sender_email,
    )


def match_conditions(filters: dict[str, Any]) -> list[Any] | None:
    """Condiciones de SQL de una búsqueda guardada; None si sus filtros ya no son válidos."""
    from app.api.routes.saved_searches import SavedSearchFilters

    try:
        parsed = SavedSearchFilters.model_validate(filters)
    except ValidationError:
        return None
    return catalog_filters(**parsed.model_dump(include=set(MATCH_FILTERS)))


def saved_search_emails(db: Session, property_: Property, base_url: str) -> list[Email]:
    """Un correo por usuario con alguna búsqueda con avisos que encaja con el anuncio nuevo.

    Al anunciante no se le avisa de su propio anuncio.
    """
    searches = db.execute(
        select(SavedSearch, User)
        .join(User, User.id == SavedSearch.user_id)
        .where(SavedSearch.notifications_enabled.is_(True), User.is_active.is_(True))
        .order_by(SavedSearch.user_id, SavedSearch.created_at)
    ).all()

    matches: dict[int, tuple[User, list[str]]] = {}
    for search, user in searches:
        if user.id == property_.owner_id:
            continue
        conditions = match_conditions(search.filters)
        if conditions is None:
            continue
        found = db.scalar(select(Property.id).where(Property.id == property_.id, *conditions))
        if found is not None:
            matches.setdefault(user.id, (user, []))[1].append(search.name)

    url = property_url(base_url, property_.id)
    emails = []
    for user, names in matches.values():
        greeting = f"Hola {user.full_name}," if user.full_name else "Hola,"
        listed = ", ".join(f"«{name}»" for name in names)
        text = (
            f"{greeting}\n\n"
            f"Hay un anuncio nuevo que encaja con tu búsqueda {listed}:\n\n"
            f"{property_.title}\n"
            f"{property_.location} · {euros(property_.price)}\n"
            f"{url}\n\n"
            "Puedes desactivar estos avisos en «Mis búsquedas guardadas».\n\n"
            "Llar"
        )
        emails.append(Email(to=user.email, subject=f"Nuevo anuncio: {property_.title}", text=text))
    return emails
