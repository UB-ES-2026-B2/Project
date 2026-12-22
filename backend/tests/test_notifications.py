"""US 2.1.3 y US 1.8.3: avisos por correo al anunciante y a las búsquedas guardadas."""

import logging
from collections.abc import Generator
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.location import Location
from app.models.property import Property
from app.models.saved_search import SavedSearch
from app.models.user import User
from app.services import mail
from app.services.mail import Email, LogMailer, SesMailer, get_mailer, send_quietly
from app.services.notifications import euros, match_conditions

# Reutiliza los fixtures PostgreSQL con savepoint y la configuración de autenticación.
from tests.test_auth import auth_settings, client, db  # noqa: F401


class FakeMailer:
    def __init__(self) -> None:
        self.sent: list[Email] = []

    def send(self, email: Email) -> None:
        self.sent.append(email)


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> Generator[list[Email], None, None]:
    monkeypatch.setenv("PUBLIC_BASE_URL", "https://llar.example")
    get_settings.cache_clear()
    fake = FakeMailer()
    app.dependency_overrides[get_mailer] = lambda: fake
    yield fake.sent
    app.dependency_overrides.pop(get_mailer, None)


def make_user(db: Session, email: str, name: str | None = None) -> User:  # noqa: F811
    user = User(email=email, hashed_password=hash_password("clave-segura"), full_name=name)
    db.add(user)
    db.flush()
    return user


def auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id, get_settings())}"}


def lead_payload() -> dict:
    return {
        "sender_name": "Laura Gómez",
        "sender_email": "laura@example.com",
        "sender_phone": "+34 612 34 56 78",
        "message_type": "visit_request",
        "message": "Hola, me gustaría concertar una visita este sábado por la mañana.",
    }


# --- US 2.1.3: nuevo interesado -----------------------------------------------------------


def test_lead_emails_the_owner_with_reply_to_the_sender(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
    outbox: list[Email],
) -> None:
    owner = make_user(db, "anunciante@example.com", "Marta")
    listing = Property(
        title="Piso con terraza",
        location="Gràcia",
        price=250000,
        bedrooms=2,
        bathrooms=1,
        area=80,
        owner_id=owner.id,
    )
    db.add(listing)
    db.flush()

    response = client.post(f"/api/v1/properties/{listing.id}/leads", json=lead_payload())

    assert response.status_code == 201
    assert len(outbox) == 1
    email = outbox[0]
    assert email.to == "anunciante@example.com"
    assert email.reply_to == "laura@example.com"
    assert email.subject == "Nuevo interesado en «Piso con terraza»"
    assert "Hola Marta," in email.text
    assert "Laura Gómez quiere visitar el inmueble" in email.text
    assert "+34612345678" in email.text
    assert f"https://llar.example/inmueble/{listing.id}" in email.text


def test_lead_on_a_listing_without_owner_sends_nothing(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
    outbox: list[Email],
) -> None:
    listing = Property(
        title="Piso de demo", location="Barcelona", price=200000, bedrooms=1, bathrooms=1, area=50
    )
    db.add(listing)
    db.flush()

    response = client.post(f"/api/v1/properties/{listing.id}/leads", json=lead_payload())

    assert response.status_code == 201
    assert outbox == []


# --- US 1.8.3: novedades de búsquedas guardadas ---------------------------------------------


@pytest.fixture
def area(db: Session) -> tuple[Location, Location]:  # noqa: F811
    city = Location(name="Ciutat Avisos", type="city")
    db.add(city)
    db.flush()
    neighborhood = Location(name="Barri Avisos", type="neighborhood", parent_id=city.id)
    db.add(neighborhood)
    db.flush()
    return city, neighborhood


def save_search(db: Session, user: User, name: str, filters: dict, enabled: bool = True) -> None:  # noqa: F811
    db.add(SavedSearch(user_id=user.id, name=name, filters=filters, notifications_enabled=enabled))
    db.flush()


def publish(client: TestClient, owner: User, location_id: int) -> int:  # noqa: F811
    response = client.post(
        "/api/v1/properties",
        headers=auth(owner),
        json={
            "title": "Ático con vistas",
            "location_id": location_id,
            "operation_type": "sale",
            "property_type": "flat",
            "description": "Ático luminoso con terraza.",
            "address": "Carrer dels Avisos 1",
            "price": "275000",
            "bedrooms": 2,
            "bathrooms": 1,
            "floor": "attic",
            "area": 90,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_publishing_emails_each_user_whose_saved_search_matches_once(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
    outbox: list[Email],
    area: tuple[Location, Location],
) -> None:
    city, neighborhood = area
    owner = make_user(db, "anunciante@example.com")
    buyer = make_user(db, "compradora@example.com", "Jordi")
    renter = make_user(db, "inquilino@example.com")
    muted = make_user(db, "silencio@example.com")
    save_search(db, buyer, "Pisos en la ciudad", {"location_id": city.id, "operation_type": "sale"})
    save_search(db, buyer, "Hasta 300.000", {"max_price": 300000, "min_rooms": 2})
    save_search(db, buyer, "Muy barato", {"max_price": 100000})
    save_search(db, renter, "Alquiler", {"operation_type": "rent"})
    save_search(db, muted, "Sin avisos", {"location_id": city.id}, enabled=False)
    save_search(db, owner, "Lo mío", {"location_id": neighborhood.id})

    property_id = publish(client, owner, neighborhood.id)

    assert [email.to for email in outbox] == ["compradora@example.com"]
    email = outbox[0]
    assert email.subject == "Nuevo anuncio: Ático con vistas"
    assert "Hola Jordi," in email.text
    assert "«Pisos en la ciudad», «Hasta 300.000»" in email.text
    assert "Muy barato" not in email.text
    assert "275.000 €" in email.text
    assert f"https://llar.example/inmueble/{property_id}" in email.text


def test_publishing_with_no_matching_search_sends_nothing(
    client: TestClient,  # noqa: F811
    db: Session,  # noqa: F811
    outbox: list[Email],
    area: tuple[Location, Location],
) -> None:
    _, neighborhood = area
    owner = make_user(db, "anunciante@example.com")
    renter = make_user(db, "inquilino@example.com")
    save_search(db, renter, "Alquiler", {"operation_type": "rent"})

    publish(client, owner, neighborhood.id)

    assert outbox == []


def test_saved_search_with_invalid_filters_is_skipped() -> None:
    assert match_conditions({"unknown": 1}) is None
    assert match_conditions({}) == []


def test_euros_formats_the_price() -> None:
    assert euros(1250000) == "1.250.000 €"
    assert euros(None) == "precio a consultar"


# --- Envío ----------------------------------------------------------------------------------


def test_without_mail_from_nothing_is_sent() -> None:
    assert isinstance(get_mailer(Settings(mail_from=None)), LogMailer)


def test_with_mail_from_it_uses_ses(monkeypatch: pytest.MonkeyPatch) -> None:
    mail.ses_mailer.cache_clear()
    monkeypatch.setattr(mail.boto3, "client", Mock())

    mailer = get_mailer(Settings(mail_from="avisos@example.com", aws_region="eu-west-1"))

    assert isinstance(mailer, SesMailer)
    assert mailer.sender == "avisos@example.com"
    mail.ses_mailer.cache_clear()


def test_ses_mailer_sends_plain_text_with_reply_to(monkeypatch: pytest.MonkeyPatch) -> None:
    ses = Mock()
    monkeypatch.setattr(mail.boto3, "client", Mock(return_value=ses))

    SesMailer("avisos@example.com", "eu-west-1").send(
        Email(to="a@example.com", subject="Asunto", text="Hola", reply_to="b@example.com")
    )

    ses.send_email.assert_called_once()
    kwargs = ses.send_email.call_args.kwargs
    assert kwargs["FromEmailAddress"] == "avisos@example.com"
    assert kwargs["Destination"] == {"ToAddresses": ["a@example.com"]}
    assert kwargs["ReplyToAddresses"] == ["b@example.com"]
    assert kwargs["Content"]["Simple"]["Body"]["Text"]["Data"] == "Hola"


def test_send_quietly_logs_failures_and_keeps_going(caplog: pytest.LogCaptureFixture) -> None:
    sent: list[str] = []

    class Flaky:
        def send(self, email: Email) -> None:
            if email.to == "falla@example.com":
                raise RuntimeError("SES caído")
            sent.append(email.to)

    with caplog.at_level(logging.ERROR):
        send_quietly(
            Flaky(),
            [
                Email(to="falla@example.com", subject="Uno", text="x"),
                Email(to="ok@example.com", subject="Dos", text="y"),
            ],
        )

    assert sent == ["ok@example.com"]
    assert "No se pudo enviar el correo: Uno" in caplog.text


def test_log_mailer_does_not_log_the_body(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.INFO):
        LogMailer().send(Email(to="a@example.com", subject="Asunto", text="secreto"))

    assert "Asunto" in caplog.text
    assert "secreto" not in caplog.text
    assert "a@example.com" not in caplog.text
