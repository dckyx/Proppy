"""Własne domeny biur: rozróżnianie domen platformy od domen klientów.

Strona publiczna biura może działać pod domeną klienta (np. www.moje-biuro.pl),
a CRM zawsze zostaje pod adresem platformy (biuro.<DOMAIN>/crm).
"""

from __future__ import annotations

from django.conf import settings
from django.core.cache import cache

from .models import Domain

HOST_CACHE_SECONDS = 60


def platform_root() -> str:
    return getattr(settings, "PLATFORM_TENANT_ROOT", "localhost").split(":")[0].lower()


def normalize_host(host: str) -> str:
    return (host or "").strip().lower().split(":")[0].rstrip(".")


def is_platform_host(host: str) -> bool:
    """True dla hosta pod domeną platformy (biuro.<root>) lub samego rootu."""
    h = normalize_host(host)
    root = platform_root()
    return h == root or h.endswith(f".{root}")


def custom_domains(tenant) -> list[str]:
    """Domeny klienta (spoza platformy): główna pierwsza, potem wg kolejności dodania."""
    rows = Domain.objects.filter(tenant=tenant).order_by("-is_primary", "id")
    return [d.domain for d in rows if not is_platform_host(d.domain)]


def canonical_domain(tenant) -> str | None:
    """Domena, pod którą strona publiczna ma być kanoniczna (albo None)."""
    domains = custom_domains(tenant)
    return domains[0] if domains else None


def platform_host_for(host: str) -> str | None:
    """Dla domeny klienta zwraca adres platformy tego biura (do walidacji hosta i routingu).

    Dzięki temu ALLOWED_HOSTS nie musi znać domen klientów: do Django trafia host
    pod domeną platformy, a oryginalny zostaje w `X-Original-Host`. Zwraca None, gdy
    domena nie jest przypisana do żadnego biura. Wynik trzymamy chwilę w cache.
    """
    h = normalize_host(host)
    if not h:
        return None
    key = f"tenant-host:{h}"
    cached = cache.get(key)
    if cached is not None:
        return cached or None
    result = ""
    row = Domain.objects.filter(domain__iexact=h).select_related("tenant").first()
    if row is not None:
        own = (
            Domain.objects.filter(tenant=row.tenant)
            .order_by("-is_primary", "id")
        )
        for d in own:
            if is_platform_host(d.domain):
                result = d.domain
                break
    cache.set(key, result, HOST_CACHE_SECONDS)
    return result or None
