"""Weryfikacja Cloudflare Turnstile po stronie serwera. Sprawdzamy token z formularza w usłudze Cloudflare."""

import json
import logging
import urllib.parse
import urllib.request

from django.conf import settings
from rest_framework import status
from rest_framework.response import Response

from Backend_CRM.ratelimit import client_ip

logger = logging.getLogger(__name__)

VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
FIELD = "turnstile_token"


def turnstile_enabled() -> bool:
    return bool(getattr(settings, "TURNSTILE_SECRET_KEY", ""))


def _verify(token: str, ip: str) -> bool:
    payload = urllib.parse.urlencode(
        {"secret": settings.TURNSTILE_SECRET_KEY, "response": token, "remoteip": ip}
    ).encode()
    request = urllib.request.Request(VERIFY_URL, data=payload, method="POST")  # noqa: S310 - stały adres https
    try:
        with urllib.request.urlopen(request, timeout=5) as resp:  # noqa: S310
            return bool(json.load(resp).get("success"))
    except Exception:  # noqa: BLE001 - brak odpowiedzi Cloudflare = odrzucenie
        logger.warning("Weryfikacja Turnstile nie powiodła się", exc_info=True)
        return False


def turnstile_failed(request):
    """Funkcja zwraca None, gdy żądanie przeszło sprawdzenie (albo Turnstile jest wyłączony), a w przeciwnym razie odpowiedź 400."""
    if not turnstile_enabled():
        return None
    data = request.data if hasattr(request.data, "get") else {}
    token = str(data.get(FIELD) or "").strip()
    if token and len(token) <= 2048 and _verify(token, client_ip(request)):
        return None
    return Response(
        {"detail": "Nie udało się potwierdzić, że nie jesteś robotem. Odśwież stronę i spróbuj ponownie.", "code": "turnstile"},
        status=status.HTTP_400_BAD_REQUEST,
    )
