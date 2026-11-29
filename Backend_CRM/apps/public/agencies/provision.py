"""
Provisioning tenanta: Agency + Domain + pierwszy admin w schemacie biura.
"""

from __future__ import annotations

import re

from apps.public.agencies.models import Agency, Domain
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django_tenants.utils import schema_context

RESERVED_SLUGS = {
    "public",
    "tiger",
    "tiger_data",
    "tiger-data",
    "topology",
    "postgres",
    "www",
    "saas",
    "admin",
    "api",
    "crm",
    "static",
    "media",
}

SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def normalize_slug(raw: str) -> str:
    slug = (raw or "").strip().lower().replace("_", "-")
    slug = re.sub(r"[^a-z0-9-]+", "-", slug)
    slug = re.sub(r"-{2,}", "-", slug).strip("-")
    return slug


def validate_slug(slug: str) -> str | None:
    """Zwraca komunikat błędu albo None."""
    if not slug or not SLUG_RE.match(slug):
        return "Slug: małe litery, cyfry i myślniki (np. moje-biuro)."
    if slug in RESERVED_SLUGS or slug.startswith("pg-"):
        return "Ten adres jest zarezerwowany."
    if len(slug) > 48:
        return "Slug jest za długi (max 48)."
    return None


DOMAIN_RE = re.compile(r"^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")


def normalize_domain(raw: str) -> str:
    host = (raw or "").strip().lower()
    host = re.sub(r"^https?://", "", host).split("/")[0].split(":")[0]
    return host.rstrip(".")


def validate_domain(host: str, *, exclude_tenant_id: int | None = None) -> str | None:
    """Błąd walidacji własnej domeny biura (np. moje-biuro.pl) albo None."""
    if not DOMAIN_RE.match(host):
        return "Podaj poprawną domenę, np. moje-biuro.pl."
    root = getattr(settings, "PLATFORM_TENANT_ROOT", "localhost").split(":")[0].lower()
    if host == root or host.endswith(f".{root}"):
        return f"Domeny z końcówką {root} są tworzone automatycznie z adresu biura."
    taken = Domain.objects.filter(domain__iexact=host)
    if exclude_tenant_id:
        taken = taken.exclude(tenant_id=exclude_tenant_id)
    if taken.exists():
        return "Ta domena jest już przypisana do innego biura."
    return None


def default_tenant_domain(slug: str) -> str:
    """
    Hostname domeny tenanta (bez portu), np. moje-biuro.localhost.
    ROOT_DOMAIN z FE to localhost:3000 — w Domain trzymamy host bez portu.
    """
    root = getattr(settings, "PLATFORM_TENANT_ROOT", "localhost")
    root = root.split(":")[0].strip().lower() or "localhost"
    return f"{slug}.{root}"


def login_url_for(host: str) -> str:
    """Adres logowania do CRM: lokalnie http z portem frontendu, w produkcji https."""
    local = host == "localhost" or host.endswith(".localhost")
    return f"http://{host}:3000/crm/login" if local else f"https://{host}/crm/login"


def provision_agency(
    *,
    name: str,
    slug: str,
    admin_email: str,
    admin_password: str,
    admin_first_name: str = "",
    admin_last_name: str = "",
    email: str = "",
    phone: str = "",
    nip: str = "",
    custom_domain: str = "",
    personal_email: str = "",
    must_change_password: bool = False,
) -> dict:
    """
    Tworzy Agency (schemat), Domain oraz użytkownika role=admin w schemacie.
    Wywoływać wyłącznie ze schematu publicznego.
    """
    slug = normalize_slug(slug)
    err = validate_slug(slug)
    if err:
        raise ValueError(err)

    schema_name = slug  # jak hobby-housing
    domain_host = default_tenant_domain(slug)
    admin_email = admin_email.strip().lower()
    name = name.strip()
    if not name:
        raise ValueError("Podaj nazwę biura.")
    if not admin_email or "@" not in admin_email:
        raise ValueError("Podaj poprawny e-mail administratora.")
    if len(admin_password or "") < 8:
        raise ValueError("Hasło musi mieć co najmniej 8 znaków.")

    custom_domain = normalize_domain(custom_domain)
    if custom_domain:
        err = validate_domain(custom_domain)
        if err:
            raise ValueError(err)

    if Agency.objects.filter(schema_name=schema_name).exists():
        raise ValueError("Biuro o tym adresie już istnieje.")
    if Domain.objects.filter(domain__iexact=domain_host).exists():
        raise ValueError("Domena jest już zajęta.")

    with transaction.atomic():
        agency = Agency(
            schema_name=schema_name,
            name=name[:255],
            email=(email or admin_email)[:254],
            phone=(phone or "")[:20],
            nip=(nip or "")[:20] or None,
            theme_settings={},
            seo_metadata={"title": name, "description": f"{name} — oferty nieruchomości."},
        )
        agency.save()  # auto_create_schema=True

        Domain.objects.create(
            domain=domain_host,
            tenant=agency,
            is_primary=not custom_domain,
        )
        if custom_domain:  # własna domena jest główna, adres techniczny zostaje zapasowy
            Domain.objects.create(domain=custom_domain, tenant=agency, is_primary=True)

        User = get_user_model()
        username = admin_email.split("@")[0][:100] or "admin"
        base = username
        n = 1
        with schema_context(schema_name):
            while User.objects.filter(username=username).exists():
                username = f"{base}{n}"[:150]
                n += 1
            user = User.objects.create_user(
                username=username,
                email=admin_email,
                password=admin_password,
                first_name=(admin_first_name or "").strip()[:150],
                last_name=(admin_last_name or "").strip()[:150],
                role="admin",
                is_owner=True,
                personal_email=(personal_email or "").strip(),
                must_change_password=must_change_password,
                is_active=True,
                is_staff=False,
                is_superuser=False,
            )

    return {
        "agency": {
            "id": agency.id,
            "name": agency.name,
            "schema_name": agency.schema_name,
            "email": agency.email or "",
            "phone": agency.phone or "",
            "nip": agency.nip or "",
        },
        "domain": custom_domain or domain_host,
        "technical_domain": domain_host,
        "slug": slug,
        "admin": {
            "id": user.id,
            "email": user.email,
            "username": user.username,
            "role": user.role,
        },
        "crm_login_hint": login_url_for(custom_domain or domain_host),
    }
