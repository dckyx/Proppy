"""E-mail do klienta o umówionym spotkaniu (oględziny, spotkanie): HTML + wersja tekstowa.

Wysyłany tylko na prośbę agenta (przy zapisie spotkania albo przyciskiem), nigdy
automatycznie. Zawiera termin, krótki opis oferty z linkiem do strony biura i dane
kontaktowe agenta; do wiadomości dołączony jest plik .ics.
"""

from __future__ import annotations

import logging
import os
import re
from decimal import Decimal
from html import escape
from zoneinfo import ZoneInfo

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import connection
from django.utils import timezone
from django.utils.text import slugify

from apps.tenant.operations.appointment_notify import appointment_location
from apps.tenant.operations.calendar_ics import appointment_title, build_ics

logger = logging.getLogger(__name__)

TZ = ZoneInfo("Europe/Warsaw")
DEFAULT_COLOR = "#0c1f1a"
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")

HEADLINE = {
    "created": "Umówiliśmy spotkanie",
    "updated": "Zmieniliśmy termin spotkania",
}
MONTHS = [
    "stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca",
    "lipca", "sierpnia", "września", "października", "listopada", "grudnia",
]
WEEKDAYS = [
    "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota", "niedziela",
]


def site_base_url(request) -> str:
    """Adres strony biura (bez /crm), np. https://biuro.domena.pl lub http://x.localhost:3000.

    Jeśli biuro ma własną domenę, linki dla klientów prowadzą na nią.
    """
    tenant = getattr(connection, "tenant", None)
    if tenant is not None and getattr(tenant, "pk", None):
        from apps.public.agencies.domains import canonical_domain

        custom = canonical_domain(tenant)
        if custom:
            return f"https://{custom}"
    hostname, _, port = request.get_host().partition(":")
    local = hostname == "localhost" or hostname.endswith(".localhost")
    if not port:
        port = os.environ.get("CRM_FRONTEND_PORT", "3000" if local else "")
    scheme = "http" if local else "https"
    return f"{scheme}://{hostname}{':' + port if port else ''}"


def public_offer_url(base_url: str, prop) -> str:
    return f"{base_url}/oferty/{slugify(prop.title) or 'oferta'}-{prop.pk}"


def _color() -> str:
    theme = getattr(connection.tenant, "theme_settings", None) or {}
    value = str(theme.get("primary_color") or "")
    return value if _HEX.match(value) else DEFAULT_COLOR


def _when_parts(appt) -> tuple[str, str]:
    start = appt.start_time.astimezone(TZ)
    end = appt.end_time.astimezone(TZ)
    day = (
        f"{WEEKDAYS[start.weekday()].capitalize()}, {start.day} "
        f"{MONTHS[start.month - 1]} {start.year}"
    )
    return day, f"{start:%H:%M}–{end:%H:%M}"


def _price(prop) -> str:
    value = prop.price
    if value is None:
        return ""
    amount = f"{Decimal(value):,.0f}".replace(",", " ")
    return f"{amount} {prop.currency}"


def _facts(prop) -> list[tuple[str, str]]:
    facts = []
    price = _price(prop)
    if price:
        facts.append(("Cena", price))
    if prop.area:
        facts.append(("Powierzchnia", f"{Decimal(prop.area):.0f} m²"))
    flat = getattr(prop, "propertyflat", None)
    if flat is not None and flat.rooms:
        facts.append(("Pokoje", str(flat.rooms)))
    return facts


def _agent_name(agent) -> str:
    return f"{agent.first_name} {agent.last_name}".strip() or agent.email


def _row(label: str, value: str) -> str:
    return (
        '<tr><td style="padding:4px 12px 4px 0;color:#6b7280;font-size:13px;'
        f'vertical-align:top">{escape(label)}</td>'
        f'<td style="padding:4px 0;font-size:14px;color:#111827">{escape(value)}</td></tr>'
    )


def render(appt, kind: str, base_url: str) -> tuple[str, str, str]:
    """Zwraca (temat, tekst, html)."""
    agency = getattr(connection.tenant, "name", "") or "Biuro nieruchomości"
    color = _color()
    day, hours = _when_parts(appt)
    prop = appt.property
    place = appointment_location(appt)
    agent = appt.agent
    client = appt.client
    office_email = (getattr(connection.tenant, "email", "") or "").strip()
    greeting = f"Dzień dobry {client.first_name}," if client.first_name else "Dzień dobry,"
    headline = HEADLINE[kind]
    kind_label = {
        "viewing": "Oględziny nieruchomości",
        "call": "Rozmowa telefoniczna",
        "other": "Wydarzenie",
    }.get(appt.meeting_type, "Spotkanie")
    what = f"{kind_label}: {prop.title}" if prop else kind_label
    prefix = "Zmiana terminu – " if kind == "updated" else ""
    subject = f"{prefix}{what}, {day.split(', ', 1)[1]} {hours}"
    offer_url = public_offer_url(base_url, prop) if prop else ""

    # --- tekst ---
    text = [greeting, "", f"{headline} ({kind_label.lower()}).", ""]
    text += [f"Termin: {day}, {hours}"]
    if place:
        text.append(f"Miejsce: {place}")
    if prop:
        text += ["", f"Oferta: {prop.title}"]
        text += [f"{k}: {v}" for k, v in _facts(prop)]
        text.append(f"Zobacz ofertę: {offer_url}")
    text += ["", f"Opiekun: {_agent_name(agent)}"]
    if agent.phone:
        text.append(f"Telefon: {agent.phone}")
    if office_email:
        text.append(f"E-mail biura: {office_email}")
    text += [
        "",
        "W załączniku jest plik .ics - dodasz nim spotkanie do kalendarza.",
        "Jeśli termin Ci nie pasuje, skontaktuj się z opiekunem.",
        "",
        agency,
    ]

    # --- HTML ---
    when_rows = _row("Termin", f"{day}, {hours}") + (
        _row("Miejsce", place) if place else ""
    )
    offer_block = ""
    if prop:
        facts = "".join(_row(k, v) for k, v in _facts(prop))
        offer_block = (
            '<div style="margin:20px 0;padding:16px;border:1px solid #e5e7eb;'
            'border-radius:10px">'
            '<div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;'
            'color:#6b7280">Oferta</div>'
            f'<div style="font-size:17px;font-weight:600;margin:4px 0 8px">'
            f"{escape(prop.title)}</div>"
            f'<table role="presentation" cellpadding="0" cellspacing="0">{facts}</table>'
            f'<a href="{escape(offer_url)}" style="display:inline-block;margin-top:14px;'
            f"padding:10px 18px;background:{color};color:#ffffff;text-decoration:none;"
            'border-radius:8px;font-size:14px;font-weight:600">Zobacz ofertę</a></div>'
        )
    phone_row = _row("Telefon", agent.phone) if agent.phone else ""
    email_row = _row("E-mail biura", office_email) if office_email else ""
    html = f"""<!doctype html>
<html lang="pl"><body style="margin:0;padding:24px 12px;background:#f3f4f6;
font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#111827">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0"
 style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:{color};padding:20px 28px;color:#ffffff;
 font-size:18px;font-weight:600">{escape(agency)}</td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 6px;font-size:15px">{escape(greeting)}</p>
<h1 style="margin:0 0 18px;font-size:22px;line-height:1.3">{escape(headline)}</h1>
<div style="padding:14px 16px;background:#f9fafb;border-radius:10px">
<div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#6b7280">
{escape(kind_label)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:6px">
{when_rows}</table></div>
{offer_block}
<div style="margin-top:20px;font-size:14px">
<div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#6b7280">
Twój opiekun</div>
<div style="font-weight:600;margin:4px 0">{escape(_agent_name(agent))}</div>
<table role="presentation" cellpadding="0" cellspacing="0">
{phone_row}{email_row}</table></div>
<p style="margin:22px 0 0;font-size:13px;color:#6b7280">
W załączniku jest plik kalendarza (.ics). Jeśli termin Ci nie pasuje,
skontaktuj się z opiekunem.</p>
</td></tr></table>
<p style="font-size:12px;color:#9ca3af;margin:14px 0 0">{escape(agency)}</p>
</td></tr></table></body></html>"""
    return subject, "\n".join(text), html


def send_client_email(appt, kind: str, base_url: str) -> bool:
    """Wysyła e-mail do klienta spotkania. Zwraca True, gdy wiadomość wyszła."""
    client = appt.client
    target = (getattr(client, "email", "") or "").strip()
    office_email = (getattr(connection.tenant, "email", "") or "").strip()
    if not target or appt.meeting_type == "acquisition":
        return False
    try:
        subject, text, html = render(appt, kind, base_url)
        msg = EmailMultiAlternatives(
            subject,
            text,
            settings.DEFAULT_FROM_EMAIL,
            [target],
            reply_to=[office_email] if office_email else None,
        )
        msg.attach_alternative(html, "text/html")
        ics = build_ics(
            appt,
            description=(f"Opiekun: {_agent_name(appt.agent)} {appt.agent.phone}").strip(),
            location=appointment_location(appt),
        )
        msg.attach("spotkanie.ics", ics, "text/calendar; charset=utf-8")
        sent = bool(msg.send(fail_silently=False))
    except Exception:  # noqa: BLE001 — poczta nie może psuć zapisu spotkania
        logger.exception("Nie wysłano e-maila do klienta (spotkanie %s)", appt.pk)
        return False
    if sent:
        appt.client_notified_at = timezone.now()
        appt.save(update_fields=["client_notified_at"])
    return sent
