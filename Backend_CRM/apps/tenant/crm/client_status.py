"""Status klienta a umowy: klient z obowiązującą umową nie jest już leadem, tylko aktywnym klientem."""

from __future__ import annotations

from django.db.models import Q
from django.utils import timezone

from apps.tenant.crm.models import AgencyContract, Client


def has_contract_in_force(client: Client) -> bool:
    """Sprawdza, czy klient ma umowę ze statusem "active", której data końca jeszcze nie minęła."""
    today = timezone.localdate()
    return (
        AgencyContract.objects.filter(client=client, status="active")
        .filter(Q(end_date__isnull=True) | Q(end_date__gte=today))
        .exists()
    )


def sync_client_status(client: Client) -> bool:
    """Zmienia status klienta z "lead" na "active", gdy obowiązuje jego umowa. Zwraca True, jeśli coś zmieniła."""
    if client.status != "lead" or not has_contract_in_force(client):
        return False
    client.status = "active"
    client.save(update_fields=["status"])
    return True
