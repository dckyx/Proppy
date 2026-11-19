"""
Logowanie administratora platformy: wyłącznie passkey (WebAuthn), bez haseł.

- Dwa składniki: login + hasło (hash w `PlatformAdmin`) oraz odcisk palca / biometria urządzenia
  (WebAuthn z wymaganą weryfikacją użytkownika, klucze w `PlatformPasskey`). Odcisk palca
  nie opuszcza urządzenia - serwer dostaje tylko podpis.
- Jedno konto zakłada polecenie `python manage.py create_platform_admin` na serwerze (nie ma
  kreatora w przeglądarce). Pierwszy odcisk palca zapisuje się przy pierwszym logowaniu, kolejne
  (np. drugie urządzenie) - po zalogowaniu. Utrata odcisku: `create_platform_admin --reset-fingerprints`.
- Sesja to krótkotrwały podpisany token (JWT) przekazywany przez BFF w ciasteczku httpOnly.
"""

from __future__ import annotations

import base64
import secrets
import time

import jwt
from django.conf import settings
from django.core.cache import cache
from rest_framework.permissions import BasePermission

AUDIENCE = "platform-admin"
CHALLENGE_TTL = 120  # sekundy na dokończenie operacji w przeglądarce


# --- konfiguracja ---------------------------------------------------------

def rp_id() -> str:
    return getattr(settings, "PLATFORM_RP_ID", "localhost")


def allowed_origins() -> list[str]:
    return list(getattr(settings, "PLATFORM_ORIGINS", ["http://localhost:3000"]))


def session_seconds() -> int:
    return int(getattr(settings, "PLATFORM_SESSION_MINUTES", 30)) * 60


# --- wyzwania (jednorazowe) -------------------------------------------------

def store_challenge(challenge: bytes, purpose: str, extra: dict | None = None) -> str:
    ticket = secrets.token_urlsafe(24)
    cache.set(
        f"pa-chal:{ticket}",
        (base64.b64encode(challenge).decode(), purpose, extra or {}),
        CHALLENGE_TTL,
    )
    return ticket


def take_challenge(ticket: str, purpose: str) -> tuple[bytes, dict] | None:
    """Wyzwanie można wykorzystać tylko raz i tylko do tej samej operacji."""
    key = f"pa-chal:{ticket}"
    entry = cache.get(key)
    cache.delete(key)
    if not entry or entry[1] != purpose:
        return None
    return base64.b64decode(entry[0]), entry[2]


MIN_PASSWORD = 12


def password_error(raw: str) -> str | None:
    if len(raw or "") < MIN_PASSWORD:
        return f"Hasło musi mieć co najmniej {MIN_PASSWORD} znaków."
    return None


# --- sesja ------------------------------------------------------------------

def issue_session() -> tuple[str, int]:
    now = int(time.time())
    ttl = session_seconds()
    token = jwt.encode(
        {"aud": AUDIENCE, "iat": now, "exp": now + ttl, "jti": secrets.token_hex(8)},
        settings.SECRET_KEY,
        algorithm="HS256",
    )
    return token, ttl


def _claims(token: str) -> dict | None:
    try:
        claims = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"], audience=AUDIENCE)
    except jwt.PyJWTError:
        return None
    if cache.get(f"pa-revoked:{claims.get('jti')}"):
        return None
    return claims


def revoke_session(token: str) -> None:
    claims = _claims(token)
    if claims:
        cache.set(f"pa-revoked:{claims['jti']}", 1, max(1, claims["exp"] - int(time.time())))


def bearer(request) -> str:
    header = request.headers.get("Authorization", "")
    return header[7:].strip() if header.lower().startswith("bearer ") else ""


class IsPlatformAdmin(BasePermission):
    """Dostęp tylko z ważnym tokenem sesji panelu platformy."""

    def has_permission(self, request, view):
        return _claims(bearer(request)) is not None
