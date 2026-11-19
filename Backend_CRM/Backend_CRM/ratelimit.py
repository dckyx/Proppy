"""Prosty limit żądań oparty o cache (Redis w Dockerze) - dla publicznych formularzy."""

from django.core.cache import cache
from rest_framework import status
from rest_framework.response import Response


def client_ip(request) -> str:
    """Adres klienta; za proxy/BFF pierwszy wpis X-Forwarded-For."""
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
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
