"""Envío de correos con Amazon SES (US 2.1.3 y US 1.8.3).

Sin MAIL_FROM no se envía nada: el aviso se escribe en el log. Así funciona igual en
local, en la CI y en un entorno que todavía no tenga el remitente verificado en SES.
"""

import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated, Any, Protocol

import boto3
from fastapi import Depends

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Email:
    to: str
    subject: str
    text: str
    reply_to: str | None = None


class Mailer(Protocol):
    def send(self, email: Email) -> None: ...


class SesMailer:
    def __init__(self, sender: str, region: str) -> None:
        self.sender = sender
        self.client: Any = boto3.client("sesv2", region_name=region)

    def send(self, email: Email) -> None:
        self.client.send_email(
            FromEmailAddress=self.sender,
            Destination={"ToAddresses": [email.to]},
            ReplyToAddresses=[email.reply_to] if email.reply_to else [],
            Content={
                "Simple": {
                    "Subject": {"Data": email.subject, "Charset": "UTF-8"},
                    "Body": {"Text": {"Data": email.text, "Charset": "UTF-8"}},
                }
            },
        )


class LogMailer:
    """Sin remitente configurado: deja constancia en el log, sin el contenido del mensaje."""

    def send(self, email: Email) -> None:
        logger.info("Correo no enviado (falta MAIL_FROM): %s", email.subject)


@lru_cache
def ses_mailer(sender: str, region: str) -> SesMailer:
    return SesMailer(sender, region)


def send_quietly(mailer: Mailer, emails: list[Email]) -> None:
    """Se ejecuta en segundo plano: un fallo de SES no puede tumbar la petición que lo lanzó."""
    for email in emails:
        try:
            mailer.send(email)
        except Exception:
            logger.exception("No se pudo enviar el correo: %s", email.subject)


def get_mailer(settings: Annotated[Settings, Depends(get_settings)]) -> Mailer:
    if not settings.mail_from:
        return LogMailer()
    return ses_mailer(settings.mail_from, settings.aws_region)
