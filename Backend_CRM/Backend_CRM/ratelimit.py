"""Prosty limit żądań liczony w cache (w Dockerze to Redis), używany głównie przy publicznych formularzach."""

from django.conf import settings
from django.core.cache import cache
from rest_framework import status
from rest_framework.response import Response


def client_ip(request) -> str:
    """Funkcja zwraca adres IP klienta. Bierzemy go z nagłówka X-Client-IP, który ustawia frontend."""
    if getattr(settings, "TRUST_CLIENT_IP_HEADER", True):
        value = request.META.get("HTTP_X_CLIENT_IP", "").strip()
        if value and len(value) <= 45:
            return value
    return request.META.get("REMOTE_ADDR", "")


def too_many_requests(request, scope: str, limit: int, window: int):
    """Funkcja liczy żądania w oknie czasowym. Jak limit jest przekroczony, to zwraca gotową odpowiedź 429."""
    key = f"rl:{scope}:{client_ip(request)}"
    count = cache.get(key, 0)
    if count >= limit:
        return Response(
            {"detail": "Zbyt wiele żądań. Spróbuj ponownie za chwilę."},
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )
    # add() ustawia okno tylko za pierwszym razem, a incr go nie przedłuża
    cache.add(key, 0, window)
    try:
        cache.incr(key)
    except ValueError:
        cache.set(key, 1, window)
    return None
