"""Własne domeny biur. Pomagają odróżnić domenę platformy od domeny klienta."""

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
    """Zwraca True, gdy host jest pod domeną platformy (np. biuro.<root>) albo jest samym rootem."""
    h = normalize_host(host)
    root = platform_root()
    return h == root or h.endswith(f".{root}")


def custom_domains(tenant) -> list[str]:
    """Zwraca domeny klienta (spoza platformy), najpierw główną, a potem resztę w kolejności dodania."""
    rows = Domain.objects.filter(tenant=tenant).order_by("-is_primary", "id")
    return [d.domain for d in rows if not is_platform_host(d.domain)]


def canonical_domain(tenant) -> str | None:
    """Zwraca domenę, pod którą strona biura ma być główna, albo None."""
    domains = custom_domains(tenant)
    return domains[0] if domains else None


def platform_host_for(host: str) -> str | None:
    """Dla domeny klienta zwraca adres platformy tego biura, dzięki temu ALLOWED_HOSTS nie musi znać domen klientów."""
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
