"""
Kopia superużytkowników Django ze schematu publicznego do każdego tenanta.

Admin tenanta loguje się przez users_user w schemacie biura — konto tylko
na publicznym nie zaloguje się na biuro-a.localhost/admin/ bez wiersza w tenantcie.
"""

from __future__ import annotations

import logging

from django.contrib.auth import get_user_model
from django.db import connection
from django_tenants.utils import get_public_schema_name, get_tenant_model, schema_context

logger = logging.getLogger(__name__)

# Pola kopiowane ze superużytkownika publicznego do kopii w tenantcie
_SYNC_FIELDS = (
    "password",
    "is_superuser",
    "is_staff",
    "is_active",
    "email",
    "first_name",
    "last_name",
    "phone",
    "role",
    "photo_url",
)


def _public_schema() -> str:
    return get_public_schema_name()


SUPERUSER_USERNAME = "superuser"  # ukryte konto, na które loguje się administrator platformy


def is_platform_superuser(user) -> bool:
    return bool(getattr(user, "is_superuser", False)) and user.get_username() == SUPERUSER_USERNAME


def _is_demo_schema(schema_name: str) -> bool:
    with schema_context(_public_schema()):
        return get_tenant_model().objects.filter(
            schema_name=schema_name, is_demo=True
        ).exists()


def remove_superusers_from_schema(schema_name: str) -> int:
    """Usuwa skopiowane konta operatorów platformy z biura (używane dla demo)."""
    if schema_name == _public_schema():
        return 0
    with schema_context(schema_name):
        deleted, _ = get_user_model().objects.filter(is_superuser=True).delete()
    return deleted


def snapshot_user(user) -> dict:
    data = {field: getattr(user, field) for field in _SYNC_FIELDS}
    data["username"] = user.get_username()
    return data


def upsert_superuser_in_schema(schema_name: str, snapshot: dict) -> None:
    """Utwórz lub zaktualizuj wiersz superużytkownika platformy w ``schema_name``."""
    if schema_name == _public_schema():
        return

    if _is_demo_schema(schema_name):
        # Biuro demo jest udostępniane klientom - nie ma w nim kont operatorów platformy.
        return

    User = get_user_model()
    username = snapshot["username"]

    with schema_context(schema_name):
        existing = User.objects.filter(username=username).first()
        if existing is not None and not existing.is_superuser:
            # Nie nadpisuj zwykłego agenta biura o tym samym loginie
            logger.warning(
                "Skip syncing platform superuser %r into schema %r: "
                "username already used by a non-superuser.",
                username,
                schema_name,
            )
            return

        defaults = {field: snapshot[field] for field in _SYNC_FIELDS}
        # Operator platformy: staff + superuser w adminie tenanta
        defaults["is_superuser"] = True
        defaults["is_staff"] = True

        User.objects.update_or_create(username=username, defaults=defaults)


def sync_superuser_to_all_tenants(user) -> int:
    """Jeden superużytkownik publiczny → każdy tenant (poza public). Zwraca liczbę."""
    if connection.schema_name != _public_schema():
        return 0
    if not user.is_superuser:
        return 0

    snapshot = snapshot_user(user)
    TenantModel = get_tenant_model()
    count = 0
    for tenant in TenantModel.objects.exclude(schema_name=_public_schema()):
        if getattr(tenant, "deleted_at", None) is not None:
            continue
        try:
            upsert_superuser_in_schema(tenant.schema_name, snapshot)
            count += 1
        except Exception:
            logger.exception(
                "Failed syncing superuser %r into schema %r",
                user.get_username(),
                tenant.schema_name,
            )
    return count


def sync_all_public_superusers_to_tenant(schema_name: str) -> int:
    """Wszyscy superużytkownicy publiczni → jeden schemat tenanta."""
    if schema_name == _public_schema():
        return 0

    User = get_user_model()
    with schema_context(_public_schema()):
        snapshots = [
            snapshot_user(u)
            for u in User.objects.filter(is_superuser=True, is_active=True)
        ]

    for snap in snapshots:
        upsert_superuser_in_schema(schema_name, snap)
    return len(snapshots)


def sync_all_platform_superusers() -> tuple[int, int]:
    """
    Pełna resynchronizacja: superużytkownicy publiczni → wszyscy tenantci.
    Zwraca (liczba_superużytkowników, liczba_zapisów_do_tenantów).
    """
    User = get_user_model()
    TenantModel = get_tenant_model()
    writes = 0

    with schema_context(_public_schema()):
        supers = list(User.objects.filter(is_superuser=True))
        tenants = list(
            TenantModel.objects.exclude(schema_name=_public_schema())
        )

    for user in supers:
        snap = snapshot_user(user)
        for tenant in tenants:
            if getattr(tenant, "deleted_at", None) is not None:
                continue
            upsert_superuser_in_schema(tenant.schema_name, snap)
            writes += 1

    return len(supers), writes
