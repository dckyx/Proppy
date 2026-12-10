"""Odbiorniki zdarzeń: audyt i powiadomienia."""

from __future__ import annotations

from django.dispatch import receiver

from apps.tenant.operations.notifications.events import (
    client_deletion_decided,
    client_deletion_requested,
    entity_changed,
    lead_created,
)
from apps.tenant.operations.notifications.notify import notify_staff, notify_user, write_audit


def _full_name(user) -> str:
    return f"{user.first_name} {user.last_name}".strip() or user.email


@receiver(lead_created, dispatch_uid="notify_on_lead_created")
def notify_about_lead(sender, lead, source, **kwargs):
    prop = lead.property
    if source == "website":
        notify_staff(
            title="Nowy lead ze strony",
            message=f"{lead.name} — oferta #{prop.pk}: {prop.title}",
            type="lead",
            link_url=f"/crm/leads?id={lead.pk}",
            extra_user=getattr(prop, "agent", None),
            email_kind="leads",
            email_subject=f"Nowe zapytanie o ofertę: {prop.title}",
            email_message=(
                f"Nowe zapytanie ze strony biura o ofertę: {prop.title}\n\n"
                f"Imię: {lead.name}\n"
                f"E-mail: {lead.email or '-'}\n"
                f"Telefon: {lead.phone or '-'}\n\n"
                f"Wiadomość:\n{lead.message or '-'}"
            ),
        )
        return
    notify_staff(
        title="Nowy lead",
        message=f"{lead.name}" + (f": {prop.title}" if prop else ""),
        type="lead",
        link_url=f"/crm/leads?id={lead.pk}",
        extra_user=getattr(prop, "agent", None) if prop else None,
    )


@receiver(entity_changed, dispatch_uid="audit_on_entity_changed")
def audit_entity_change(sender, entity_type, instance, old, new, actor, **kwargs):
    # zwykła zmiana pól to "update", a pliki umów podają własny rodzaj (file_upload, file_download…)
    write_audit(
        user=actor,
        event_type=kwargs.get("event_type", "update"),
        entity_type=entity_type,
        entity_id=instance.pk,
        old_value=old,
        new_value=new,
    )


@receiver(client_deletion_requested, dispatch_uid="notify_on_client_deletion_requested")
def notify_about_deletion_request(sender, deletion_request, actor, **kwargs):
    notify_staff(
        title="Wniosek o usunięcie klienta",
        message=f"{_full_name(actor)} chce usunąć klienta: {deletion_request.target_label}.",
        type="system",
        link_url="/crm/clients?wnioski=1",
    )


@receiver(client_deletion_decided, dispatch_uid="audit_and_notify_on_client_deletion_decided")
def handle_deletion_decision(sender, deletion_request, approved, client, actor, **kwargs):
    if approved and client is not None:
        write_audit(
            user=actor,
            event_type="delete",
            entity_type="Client",
            entity_id=client.pk,
            old_value={"requested_by": deletion_request.requested_by_id},
        )
    notify_user(
        deletion_request.requested_by,
        title="Usunięcie klienta zatwierdzone" if approved else "Usunięcie klienta odrzucone",
        message=f"Klient: {deletion_request.target_label}.",
        type="system",
        link_url="/crm/clients",
    )
