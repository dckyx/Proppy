"""Własne domeny biur. Pomagają odróżnić domenę platformy od domeny klienta."""

from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings
from django.core.cache import cache
from django.utils import timezone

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


def custom_domains(tenant, *, include_unverified: bool = False) -> list[str]:
    """Zwraca domeny klienta (spoza platformy), najpierw główną, a potem resztę w kolejności dodania.

    Domena opublikowana to taka, której własność potwierdzono (rekord TXT). Niepotwierdzonych nie pokazujemy.
    """
    rows = Domain.objects.filter(tenant=tenant).order_by("-is_primary", "id")
    return [
        d.domain
        for d in rows
        if not is_platform_host(d.domain) and (include_unverified or d.verified_at is not None)
    ]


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
    # domena klienta bez potwierdzenia własności nie obsługuje strony
    if row is not None and (is_platform_host(row.domain) or row.verified_at is not None):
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


VERIFY_PREFIX = "_proppy-verify"
DOH_URL = "https://cloudflare-dns.com/dns-query"


def verification_record(domain: Domain) -> dict:
    """Rekord TXT, który klient ustawia u rejestratora domeny, żeby potwierdzić własność."""
    return {
        "type": "TXT",
        "name": f"{VERIFY_PREFIX}.{normalize_host(domain.domain)}",
        "value": f"proppy-verify={domain.verification_token}",
    }


def lookup_txt(name: str) -> list[str]:
    """Pobiera rekordy TXT przez DNS-over-HTTPS (bez dodatkowych bibliotek); błąd sieci zgłasza jako OSError."""
    query = urllib.parse.urlencode({"name": name, "type": "TXT"})
    request = urllib.request.Request(
        f"{DOH_URL}?{query}", headers={"Accept": "application/dns-json"}
    )
    with urllib.request.urlopen(request, timeout=5) as response:  # noqa: S310 (stały adres https)
        payload = json.loads(response.read().decode("utf-8"))
    values = []
    for answer in payload.get("Answer", []) or []:
        if answer.get("type") == 16:  # TXT
            values.append(str(answer.get("data", "")).strip().strip('"'))
    return values


def verify_domain(domain: Domain) -> tuple[bool, str]:
    """Sprawdza rekord TXT domeny. Zwraca (czy potwierdzona, komunikat). Zapisuje potwierdzenie w bazie."""
    if is_platform_host(domain.domain) or domain.verified_at is not None:
        return True, "Domena jest już potwierdzona."
    record = verification_record(domain)
    try:
        found = lookup_txt(record["name"])
    except (OSError, ValueError):
        return False, "Nie udało się sprawdzić DNS. Spróbuj ponownie za chwilę."
    if record["value"] not in found:
        return False, f"Nie znaleziono rekordu TXT {record['name']} z wartością {record['value']}."
    domain.verified_at = timezone.now()
    domain.save(update_fields=["verified_at"])
    cache.delete(f"tenant-host:{normalize_host(domain.domain)}")
    return True, "Domena potwierdzona."
