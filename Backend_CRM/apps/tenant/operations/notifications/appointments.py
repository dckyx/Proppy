"""Powiadomienia o spotkaniach: nowe, zmiana terminu i przypomnienie godzinę przed."""

from __future__ import annotations

import logging
from datetime import timedelta

from django.utils import timezone
from zoneinfo import ZoneInfo

from apps.tenant.crm.calendar_ics import (
    REMINDER_MINUTES,
    appointment_title,
    attendee_names,
    build_ics,
)
from apps.tenant.operations.notifications.emails import agency_name, send_email
from apps.tenant.operations.notifications.notify import notify_user

logger = logging.getLogger(__name__)

_SUBJECT = {
    "created": "Nowe spotkanie",
    "updated": "Zmiana terminu spotkania",
    "reminder": "Przypomnienie o spotkaniu",
}


# Biura są w Polsce; serwer działa w UTC, więc godziny podajemy jawnie po polsku.
DISPLAY_TZ = ZoneInfo("Europe/Warsaw")


def _when(appt) -> str:
    start = appt.start_time.astimezone(DISPLAY_TZ)
    end = appt.end_time.astimezone(DISPLAY_TZ)
    return f"{start:%d.%m.%Y, %H:%M}–{end:%H:%M}"


def property_address(prop) -> str:
    """Pełny adres oferty do wpisania w kalendarz (agent i klient go znają)."""
    loc = getattr(prop, "location", None)
    if loc is None:
        return ""
    street = " ".join(x for x in (loc.street, loc.building_number) if x)
    return ", ".join(x for x in (street, loc.city) if x)


def appointment_location(appt) -> str:
    if appt.address:
        return appt.address
    return property_address(appt.property) if appt.property_id else ""


def _details(appt) -> str:
    lines = []
    client = appt.client
    if client is not None:
        lines.append(f"Klient: {client.first_name} {client.last_name}".strip())
        if client.phone:
            lines.append(f"Telefon: {client.phone}")
    if appt.contact_name:
        lines.append(f"Kontakt: {appt.contact_name}")
    if appt.contact_phone:
        lines.append(f"Telefon: {appt.contact_phone}")
    if appt.contact_email:
        lines.append(f"E-mail: {appt.contact_email}")
    place = appointment_location(appt)
    if place:
        lines.append(f"Adres: {place}")
    prop = appt.property
    if prop is not None:
        lines.append(f"Oferta: {prop.title}")
    if appt.external_offer_url:
        lines.append(f"Link do oferty: {appt.external_offer_url}")
    others = attendee_names(appt)
    if others:
        lines.append(f"Uczestnicy: {', '.join(others)}")
    if appt.description:
        lines.append(f"\nOpis:\n{appt.description}")
    return "\n".join(lines)


def _agent_label(agent) -> str:
    return f"{agent.first_name} {agent.last_name}".strip() or agent.email


def _recipients(appt) -> list:
    """Prowadzący spotkanie i zaproszeni agenci (aktywni, bez duplikatów)."""
    users = [appt.agent]
    for u in appt.attendees.all():
        if u.pk != appt.agent_id and u.is_active and u.deleted_at is None:
            users.append(u)
    return users


def notify_appointment(appt, kind: str, *, actor=None, only=None) -> None:
    """Dzwonek + e-mail dla prowadzącego i zaproszonych agentów.

    Dzwonek pomijamy osobie, która sama wykonała akcję. E-mail idzie zawsze
    (jeśli włączony), bo zawiera plik do kalendarza.
    """
    title = appointment_title(appt)
    minutes_left = max(
        1, round((appt.start_time - timezone.now()).total_seconds() / 60)
    )
    for user in _recipients(appt):
        if only is not None and user.pk not in only:
            continue
        invited = user.pk != appt.agent_id
        own_action = actor is not None and getattr(actor, "pk", None) == user.pk
        if kind == "reminder" or not own_action:
            text = {
                "created": "Zaproszono Cię na spotkanie" if invited else "Dodano spotkanie",
                "updated": "Zmieniono termin",
                "reminder": f"Spotkanie za {minutes_left} min",
            }[kind]
            notify_user(
                user,
                title=f"{text}: {title}"[:255],
                message=_when(appt),
                type="appointment",
                link_url="/crm/calendar",
            )
        intro = {
            "created": (
                f"{_agent_label(appt.agent)} zaprasza Cię na spotkanie."
                if invited
                else "Dodano spotkanie do Twojego kalendarza w CRM."
            ),
            "updated": "Termin spotkania został zmieniony.",
            "reminder": f"Spotkanie zaczyna się za około {minutes_left} min.",
        }[kind]
        body = (
            f"{user.first_name or 'Cześć'},\n\n"
            f"{intro}\n\n"
            f"{title}\n"
            f"Termin: {_when(appt)}\n"
            f"{_details(appt)}\n\n"
            "W załączniku jest plik .ics. Otwórz go, żeby dodać spotkanie do "
            "kalendarza w telefonie lub komputerze (z przypomnieniem godzinę "
            "przed).\n\n"
            f"{agency_name()}\n"
        )
        ics = build_ics(
            appt, description=_details(appt), location=appointment_location(appt)
        )
        send_email(
            user,
            "appointments",
            f"{_SUBJECT[kind]}: {title}",
            body,
            attachments=[("spotkanie.ics", ics, "text/calendar; charset=utf-8")],
        )


def send_due_reminders() -> int:
    """Przypomnienia dla spotkań zaczynających się w ciągu godziny (bieżący schemat)."""
    from apps.tenant.crm.models import Appointment

    now = timezone.now()
    due = (
        Appointment.objects.filter(
            status="scheduled",
            reminder_sent_at__isnull=True,
            start_time__gt=now,
            start_time__lte=now + timedelta(minutes=REMINDER_MINUTES),
            agent__is_active=True,
            agent__deleted_at__isnull=True,
        )
        .select_related("agent", "client", "property", "property__location")
        .prefetch_related("attendees")
    )
    sent = 0
    for appt in due:
        # Znacznik ustawiamy przed wysyłką: lepiej pominąć jedno przypomnienie
        # niż wysyłać je co kilka minut przy awarii poczty.
        claimed = Appointment.objects.filter(
            pk=appt.pk, reminder_sent_at__isnull=True
        ).update(reminder_sent_at=now)
        if not claimed:
            continue
        try:
            notify_appointment(appt, "reminder")
            sent += 1
        except Exception:  # noqa: BLE001
            logger.exception("Przypomnienie o spotkaniu %s nie poszło", appt.pk)
    return sent
