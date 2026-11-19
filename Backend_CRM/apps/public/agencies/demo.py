"""
Biura demonstracyjne: tworzone z panelu platformy, z danymi testowymi do pokazania klientowi.

Cykl życia: create_demo -> (reseed_demo, nowe hasło) -> convert_demo, czyli wyczyszczenie danych
testowych i przekazanie biura prawdziwemu klientowi.
"""

from __future__ import annotations

import secrets

from django.contrib.auth import get_user_model
from apps.tenant.users.platform_sync import (
    remove_superusers_from_schema,
    sync_all_public_superusers_to_tenant,
)
from django.db import transaction
from django_tenants.utils import schema_context

from .models import Agency
from .provision import provision_agency

SEED_OPTIONS = {"properties": 24, "buyers": 10, "sellers": 8, "agents": 3}


def demo_password() -> str:
    return secrets.token_urlsafe(9)


def seed_demo_data(schema_name: str) -> None:
    """Dane testowe (oferty, klienci, zgłoszenia, kalendarz). Agenci demo dostają losowe hasła."""
    from apps.tenant.crm.management.commands.seed_demo_tenant import Command

    with schema_context(schema_name):
        cmd = Command()
        cmd.stdout = open("/dev/null", "w")  # noqa: SIM115 - komenda pisze postęp na stdout
        try:
            cmd.run(dict(SEED_OPTIONS), agent_password=secrets.token_urlsafe(16))
        finally:
            cmd.stdout.close()


def wipe_business_data(schema_name: str) -> None:
    """Usuwa wszystkie dane biznesowe biura i kont poza administratorem."""
    from apps.tenant.crm import models as crm
    from apps.tenant.operations import models as ops
    from apps.tenant.properties.models import Property

    User = get_user_model()
    with schema_context(schema_name), transaction.atomic():
        for model in (
            crm.Lead,
            crm.Task,
            crm.PropertyViewing,
            crm.Appointment,
            crm.ClientPropertyMatch,
            crm.AgencyContract,
            ops.Notification,
            ops.PropertyExport,
            ops.ValuationRecord,
        ):
            model.objects.all().delete()
        Property.objects.all().delete()  # oferty chronią klientów (PROTECT), więc najpierw one
        crm.Client.objects.all().delete()
        User.objects.exclude(role="admin").delete()


def create_demo(*, name: str, slug: str, custom_domain: str = "") -> dict:
    """Tworzy biuro demo z administratorem (znane hasło, bez wymuszania zmiany) i danymi testowymi."""
    password = demo_password()
    email = f"demo@{slug}.demo"
    result = provision_agency(
        name=name,
        slug=slug,
        admin_email=email,
        admin_password=password,
        admin_first_name="Demo",
        admin_last_name="Administrator",
        email=email,
        custom_domain=custom_domain,
        must_change_password=False,
    )
    agency = Agency.objects.get(pk=result["agency"]["id"])
    agency.is_demo = True
    agency.email = ""  # fikcyjny adres logowania nie ma być widoczny jako kontakt biura na stronie
    agency.save(update_fields=["is_demo", "email"])
    remove_superusers_from_schema(agency.schema_name)
    seed_demo_data(agency.schema_name)
    return {
        "agency": agency,
        "login_url": result["crm_login_hint"],
        "email": email,
        "username": result["admin"]["username"],
        "password": password,
    }


def reseed_demo(agency: Agency) -> None:
    wipe_business_data(agency.schema_name)
    seed_demo_data(agency.schema_name)


def reset_demo_password(agency: Agency) -> dict:
    """Nowe hasło administratora demo (bez wymuszania zmiany, bo hasło trafia do klienta)."""
    password = demo_password()
    with schema_context(agency.schema_name):
        admin = get_user_model().objects.filter(role="admin", is_superuser=False).order_by("id").first()
        if admin is None:
            raise ValueError("Biuro nie ma administratora.")
        admin.set_password(password)
        admin.must_change_password = False
        admin.save()
        return {"email": admin.email, "username": admin.username, "password": password}


def convert_demo(agency: Agency, *, admin_email: str, first_name: str, last_name: str, name: str = "") -> dict:
    """
    Kończy demo: czyści dane testowe i ustawienia wyglądu, przepina administratora na prawdziwego
    klienta (nowe hasło tymczasowe, wymuszona zmiana) i zdejmuje flagę demo.
    """
    admin_email = admin_email.strip().lower()
    if "@" not in admin_email:
        raise ValueError("Podaj poprawny e-mail administratora.")
    wipe_business_data(agency.schema_name)
    password = demo_password()
    User = get_user_model()
    with schema_context(agency.schema_name):
        admin = User.objects.filter(role="admin", is_superuser=False).order_by("id").first()
        if admin is None:
            raise ValueError("Biuro nie ma administratora.")
        username = admin_email.split("@")[0][:100] or "admin"
        base, n = username, 1
        while User.objects.filter(username=username).exclude(pk=admin.pk).exists():
            username = f"{base}{n}"[:150]
            n += 1
        admin.username = username
        admin.email = admin_email
        admin.personal_email = admin_email
        admin.first_name = first_name.strip()[:150]
        admin.last_name = last_name.strip()[:150]
        admin.set_password(password)
        admin.must_change_password = True
        admin.save()
    if name.strip():
        agency.name = name.strip()[:255]
    agency.email = admin_email
    agency.theme_settings = {}
    agency.site_layout = {}
    agency.listing_settings = {}
    agency.seo_metadata = {"title": agency.name, "description": f"{agency.name} — oferty nieruchomości."}
    agency.is_demo = False
    agency.save()
    # Prawdziwe biuro dostaje konta operatorów platformy jak każde inne.
    sync_all_public_superusers_to_tenant(agency.schema_name)
    return {"username": username, "email": admin_email, "password": password}
