"""Prosty limit żądań oparty o cache (Redis w Dockerze) - dla publicznych formularzy."""

from django.conf import settings
from django.core.cache import cache
from rest_framework import status
from rest_framework.response import Response


def client_ip(request) -> str:
    """
    Adres klienta. Frontend (BFF) przekazuje go w X-Client-IP, wyliczony z nagłówka
    zaufanego proxy. X-Forwarded-For celowo ignorujemy: jego początek ustawia klient.
    Zaufanie do X-Client-IP wymaga, by Django nie był dostępny z internetu
    bezpośrednio (w produkcji tak jest); wyłącza je TRUST_CLIENT_IP_HEADER=0.
    """
    if getattr(settings, "TRUST_CLIENT_IP_HEADER", True):
        value = request.META.get("HTTP_X_CLIENT_IP", "").strip()
        if value and len(value) <= 45:
            return value
    return request.META.get("REMOTE_ADDR", "")


def too_many_requests(request, scope: str, limit: int, window: int):
    """
    Zlicza żądanie w oknie `window` sekund. Zwraca gotową odpowiedź 429, gdy
    limit `limit` został przekroczony, w przeciwnym razie None.
    """
    key = f"rl:{scope}:{client_ip(request)}"
    count = cache.get(key, 0)
    if count >= limit:
        return Response(
            {"detail": "Zbyt wiele żądań. Spróbuj ponownie za chwilę."},
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )
    # add() ustawia okno tylko za pierwszym razem; incr nie przedłuża go.
    cache.add(key, 0, window)
    try:
        cache.incr(key)
    except ValueError:
        cache.set(key, 1, window)
    return None
