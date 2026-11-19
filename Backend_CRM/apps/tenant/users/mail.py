"""Wiadomości do użytkowników CRM: dane logowania i nowe hasło tymczasowe."""

from __future__ import annotations

import logging
import os

from django.conf import settings
from django.core.mail import send_mail
from django.db import connection

logger = logging.getLogger(__name__)


def _agency_name() -> str:
    return getattr(connection.tenant, "name", "") or "CRM"


def login_url(request) -> str:
    """Adres logowania biura w CRM, np. http://xyz.localhost:3000/crm/login.

    Host biura pochodzi z nagłówka tenanta (frontend przekazuje sam hostname),
    więc port frontendu doklejamy sami. Lokalnie (*.localhost) to http i port
    CRM_FRONTEND_PORT (domyślnie 3000); poza localhostem https bez portu,
    chyba że host ma już port albo ustawiono CRM_FRONTEND_PORT.
    """
    host = request.get_host()
    hostname, _, port = host.partition(":")
    local = hostname == "localhost" or hostname.endswith(".localhost")
    if not port:
        port = os.environ.get("CRM_FRONTEND_PORT", "3000" if local else "")
    scheme = "http" if local else "https"
    return f"{scheme}://{hostname}{':' + port if port else ''}/crm/login"


def _send(user, subject: str, body: str) -> bool:
    """Wysyła na prywatny adres użytkownika. Zwraca False, gdy się nie udało."""
    target = (user.personal_email or "").strip()
    if not target:
        return False
    try:
        sent = send_mail(
            subject,
            body,
            settings.DEFAULT_FROM_EMAIL,
            [target],
            fail_silently=False,
        )
    except Exception:  # SMTP niedostępny itp. - nie wywracamy tworzenia konta
        logger.exception("Nie wysłano wiadomości do użytkownika %s", user.pk)
        return False
    return bool(sent)


def send_account_created(user, password: str, url: str) -> bool:
    name = user.first_name or "Cześć"
    body = (
        f"{name},\n\n"
        f"w biurze {_agency_name()} założono dla Ciebie konto w CRM.\n\n"
        f"Adres logowania: {url}\n"
        f"Login: {user.email}\n"
        f"Hasło tymczasowe: {password}\n\n"
        "Przy pierwszym logowaniu system poprosi o ustawienie własnego hasła. "
        "Hasło tymczasowe przestanie wtedy działać.\n"
    )
    return _send(user, f"Twoje konto w CRM: {_agency_name()}", body)


def send_password_reset(user, password: str, url: str) -> bool:
    name = user.first_name or "Cześć"
    body = (
        f"{name},\n\n"
        f"ktoś poprosił o przypomnienie hasła do CRM biura {_agency_name()}. "
        "Poniżej jest nowe hasło tymczasowe.\n\n"
        f"Adres logowania: {url}\n"
        f"Login: {user.email}\n"
        f"Hasło tymczasowe: {password}\n\n"
        "Po zalogowaniu ustawisz własne hasło. Poprzednie hasło już nie działa. "
        "Jeśli to nie Ty prosiłeś o przypomnienie, zaloguj się i zmień hasło, "
        "a administratora biura poinformuj o zdarzeniu.\n"
    )
    return _send(user, f"Nowe hasło do CRM: {_agency_name()}", body)


def send_password_change(user, password: str, url: str) -> bool:
    name = user.first_name or "Cześć"
    body = (
        f"{name},\n\n"
        f"w profilu w CRM biura {_agency_name()} poprosiłeś o zmianę hasła. "
        "Poniżej jest nowe hasło tymczasowe.\n\n"
        f"Adres logowania: {url}\n"
        f"Login: {user.email}\n"
        f"Hasło tymczasowe: {password}\n\n"
        "Zostałeś wylogowany. Zaloguj się hasłem tymczasowym, a system poprosi "
        "o ustawienie własnego hasła. Poprzednie hasło już nie działa. "
        "Jeśli to nie Ty, skontaktuj się z administratorem biura.\n"
    )
    return _send(user, f"Zmiana hasła w CRM: {_agency_name()}", body)
