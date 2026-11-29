"""Blokada logowania do panelu platformy: 3 nieudane próby = brak dostępu na 15 minut.

Próby liczymy osobno dla adresu IP i dla loginu, a blokada któregokolwiek z nich odrzuca
logowanie (także z poprawnym hasłem). Udane logowanie zeruje liczniki.
"""

from __future__ import annotations

import time

from django.core.cache import cache
from rest_framework import status
from rest_framework.response import Response

from Backend_CRM.ratelimit import client_ip

MAX_ATTEMPTS = 3
LOCK_SECONDS = 15 * 60


def _keys(request, username: str) -> list[str]:
    keys = [f"pa-lock:ip:{client_ip(request)}"]
    if username:
        keys.append(f"pa-lock:user:{username.lower()}")
    return keys


def locked_response(request, username: str = "") -> Response | None:
    """Odpowiedź 429, gdy IP albo login jest zablokowany; w przeciwnym razie None."""
    until = max((cache.get(f"{k}:until") or 0 for k in _keys(request, username)), default=0)
    remaining = int(until - time.time())
    if remaining <= 0:
        return None
    minutes = max(1, -(-remaining // 60))
    return Response(
        {
            "detail": f"Zbyt wiele nieudanych prób logowania. Dostęp zablokowany, spróbuj ponownie za {minutes} min.",
            "retry_after": remaining,
        },
        status=status.HTTP_429_TOO_MANY_REQUESTS,
        headers={"Retry-After": str(remaining)},
    )


def register_failure(request, username: str = "") -> int:
    """Zlicza nieudaną próbę. Zwraca liczbę prób, które zostały (0 = właśnie zablokowano)."""
    left = MAX_ATTEMPTS
    for key in _keys(request, username):
        cache.add(key, 0, LOCK_SECONDS)
        try:
            count = cache.incr(key)
        except ValueError:
            cache.set(key, 1, LOCK_SECONDS)
            count = 1
        if count >= MAX_ATTEMPTS:
            cache.set(f"{key}:until", time.time() + LOCK_SECONDS, LOCK_SECONDS)
            cache.delete(key)
            left = 0
        else:
            left = min(left, MAX_ATTEMPTS - count)
    return left


def reset(request, username: str = "") -> None:
    for key in _keys(request, username):
        cache.delete(key)
        cache.delete(f"{key}:until")
