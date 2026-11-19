"""
Oględziny ↔ kalendarz.

Każde oględziny mają swój termin w kalendarzu (Appointment z meeting_type="viewing"),
a termin oględzin dodany w kalendarzu tworzy wpis w dzienniku oględzin oferty.
Zmiana po jednej stronie aktualizuje drugą; usunięcie usuwa oba rekordy.
"""

from __future__ import annotations

from datetime import timedelta

from apps.tenant.crm.models import Appointment, PropertyViewing

VIEWING_MEETING_TYPE = "viewing"
DEFAULT_DURATION = timedelta(hours=1)

_APPOINTMENT_STATUS = {
    "scheduled": "scheduled",
    "completed": "completed",
    "offer": "completed",
    "cancelled": "cancelled",
}

_VIEWING_STATUS = {
    "scheduled": "scheduled",
    "completed": "completed",
    "cancelled": "cancelled",
    "no_show": "cancelled",
}


def appointment_from_viewing(
    viewing: PropertyViewing, duration: timedelta | None = None
) -> Appointment:
    appt = viewing.appointment
    if appt is None:
        appt = Appointment(meeting_type=VIEWING_MEETING_TYPE)
    if duration is None:
        duration = (
            appt.end_time - appt.start_time
            if appt.pk and appt.end_time and appt.start_time
            else DEFAULT_DURATION
        )
    appt.agent_id = viewing.agent_id
    appt.client_id = viewing.client_id
    appt.property_id = viewing.property_id
    appt.start_time = viewing.viewing_date
    appt.end_time = viewing.viewing_date + duration
    appt.status = _APPOINTMENT_STATUS.get(viewing.status, "scheduled")
    appt.save()
    if viewing.appointment_id != appt.pk:
        viewing.appointment = appt
        viewing.save(update_fields=["appointment"])
    return appt


def viewing_from_appointment(appt: Appointment) -> PropertyViewing | None:
    if appt.meeting_type != VIEWING_MEETING_TYPE or not appt.property_id:
        return None
    viewing = PropertyViewing.objects.filter(appointment=appt).first()
    if viewing is None:
        viewing = PropertyViewing(appointment=appt, client_feedback="")
    status = _VIEWING_STATUS.get(appt.status, "scheduled")
    # „Oferta” to odbyte oględziny z propozycją ceny — kalendarz zna tylko „zakończone”.
    if not (viewing.status == "offer" and status == "completed"):
        viewing.status = status
    viewing.agent_id = appt.agent_id
    viewing.client_id = appt.client_id
    viewing.property_id = appt.property_id
    viewing.viewing_date = appt.start_time
    viewing.save()
    return viewing


def linked_viewing_id(appt: Appointment) -> int | None:
    try:
        return appt.viewing.pk
    except PropertyViewing.DoesNotExist:
        return None
