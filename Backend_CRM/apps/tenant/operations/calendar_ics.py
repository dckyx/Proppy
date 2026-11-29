"""Plik .ics (iCalendar) ze spotkania: otwiera się w Apple Calendar, Kalendarzu
Windows/Outlooku i kalendarzu Androida. Tytuł pochodzi z szablonu, a w pliku jest
przypomnienie z góry ustawione na godzinę przed spotkaniem."""

from __future__ import annotations

from datetime import datetime, timezone as dt_timezone

REMINDER_MINUTES = 60

MEETING_LABELS = {
    "viewing": "Oględziny",
    "meeting": "Spotkanie",
    "call": "Telefon",
    "other": "Wydarzenie",
    "acquisition": "Spotkanie pozyskowe",
}


def attendee_names(appt) -> list[str]:
    """Imiona i nazwiska zaproszonych agentów (puste dla niezapisanego spotkania)."""
    if not getattr(appt, "pk", None):
        return []
    return [
        (f"{u.first_name} {u.last_name}".strip() or u.email)
        for u in appt.attendees.all()
    ]


def appointment_title(appt) -> str:
    """Szablon: "<Rodzaj>: <oferta> z <klient>", bez pustych części."""
    label = MEETING_LABELS.get(appt.meeting_type, "Spotkanie")
    parts = [label]
    prop = getattr(appt, "property", None)
    if prop is not None and getattr(prop, "title", ""):
        parts.append(prop.title)
    elif getattr(appt, "address", ""):
        parts.append(appt.address)
    title = ": ".join(parts)
    client = getattr(appt, "client", None)
    name = " ".join(
        x for x in (getattr(client, "first_name", ""), getattr(client, "last_name", "")) if x
    ).strip() or getattr(appt, "contact_name", "")
    if not name and getattr(appt, "pk", None):
        name = ", ".join(attendee_names(appt))
    if name:
        title += f" z {name}"
    return title


def _esc(text: str) -> str:
    return (
        str(text)
        .replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
    )


def _utc(dt: datetime) -> str:
    return dt.astimezone(dt_timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def _fold(line: str) -> str:
    """Linie iCalendar mają max 75 bajtów; dłuższe zawija się spacją."""
    raw = line.encode("utf-8")
    if len(raw) <= 75:
        return line
    out, chunk, size = [], "", 0
    for ch in line:
        n = len(ch.encode("utf-8"))
        if size + n > (75 if not out else 74):
            out.append(chunk)
            chunk, size = "", 0
        chunk += ch
        size += n
    out.append(chunk)
    return "\r\n ".join(out)


def _vevent(appt, *, description: str = "", location: str = "") -> list[str]:
    title = appointment_title(appt)
    lines = [
        "BEGIN:VEVENT",
        f"UID:appointment-{appt.pk}@proppy-crm",
        f"DTSTAMP:{_utc(datetime.now(dt_timezone.utc))}",
        f"DTSTART:{_utc(appt.start_time)}",
        f"DTEND:{_utc(appt.end_time)}",
        f"SUMMARY:{_esc(title)}",
    ]
    if getattr(appt, "status", "") == "cancelled":
        lines.append("STATUS:CANCELLED")
    if description:
        lines.append(f"DESCRIPTION:{_esc(description)}")
    if location:
        lines.append(f"LOCATION:{_esc(location)}")
    lines += [
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        f"DESCRIPTION:{_esc(title)}",
        f"TRIGGER:-PT{REMINDER_MINUTES}M",
        "END:VALARM",
        "END:VEVENT",
    ]
    return lines


def _details(appt) -> tuple[str, str]:
    """Opis i miejsce wydarzenia z danych spotkania (do pliku kalendarza)."""
    parts = []
    client = getattr(appt, "client", None)
    if client is not None:
        name = f"{client.first_name} {client.last_name}".strip()
        phone = f" ({client.phone})" if getattr(client, "phone", "") else ""
        parts.append(f"Klient: {name}{phone}")
    elif getattr(appt, "contact_name", ""):
        parts.append(f"Kontakt: {appt.contact_name} {appt.contact_phone}".strip())
    if getattr(appt, "description", ""):
        parts.append(appt.description)
    prop = getattr(appt, "property", None)
    location = getattr(appt, "address", "") or ""
    if prop is not None and not location:
        loc = getattr(prop, "location", None)
        if loc is not None:
            location = ", ".join(
                x for x in (f"{loc.street} {loc.building_number}".strip(), loc.city) if x
            )
    return "\n".join(parts), location


def build_calendar(appointments, *, name: str = "Proppy CRM") -> str:
    """Cały kalendarz (wiele spotkań) jako jeden plik .ics / źródło subskrypcji."""
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Proppy CRM//PL",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{_esc(name)}",
        "X-WR-TIMEZONE:Europe/Warsaw",
        # Aplikacje kalendarza odświeżają subskrypcję co godzinę.
        "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
        "X-PUBLISHED-TTL:PT1H",
    ]
    for appt in appointments:
        description, location = _details(appt)
        lines += _vevent(appt, description=description, location=location)
    lines.append("END:VCALENDAR")
    return "\r\n".join(_fold(x) for x in lines) + "\r\n"


def build_ics(appt, *, description: str = "", location: str = "") -> str:
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Proppy CRM//PL",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
    ]
    lines += _vevent(appt, description=description, location=location)
    lines.append("END:VCALENDAR")
    return "\r\n".join(_fold(x) for x in lines) + "\r\n"
