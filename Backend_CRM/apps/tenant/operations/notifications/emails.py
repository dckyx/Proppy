"""Powiadomienia e-mail w CRM (spotkania i nowe leady)."""

from __future__ import annotations

import logging

from django.conf import settings
from django.core.mail import EmailMessage
from django.db import connection

logger = logging.getLogger(__name__)

# rodzaj powiadomienia i odpowiadające mu pole w modelu User
PREF_FIELDS = {
    "appointments": "email_notify_appointments",
    "leads": "email_notify_leads",
}


def recipient_address(user) -> str:
    """Zwraca adres, na który wysyłamy powiadomienia użytkownika."""
    return (getattr(user, "personal_email", "") or "").strip()


def wants_email(user, kind: str) -> bool:
    field = PREF_FIELDS.get(kind)
    return bool(field and getattr(user, field, False))


def agency_name() -> str:
    return getattr(connection.tenant, "name", "") or "CRM"


def send_email(
    user,
    kind: str,
    subject: str,
    body: str,
    *,
    attachments: list[tuple[str, str, str]] | None = None,
) -> bool:
    """Wysyła wiadomość, jeśli użytkownik ją włączył i ma adres. Nie rzuca błędów."""
    if user is None or not wants_email(user, kind):
        return False
    target = recipient_address(user)
    if not target:
        return False
    try:
        msg = EmailMessage(subject, body, settings.DEFAULT_FROM_EMAIL, [target])
        for name, content, mimetype in attachments or []:
            msg.attach(name, content, mimetype)
        return bool(msg.send(fail_silently=False))
    except Exception:  # SMTP niedostępny - nie wywracamy zapisu spotkania/leada
        logger.exception("Nie wysłano powiadomienia e-mail (user=%s)", user.pk)
        return False
