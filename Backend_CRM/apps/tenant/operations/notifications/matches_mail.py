"""E-mail do klienta z wybranymi ofertami z dopasowania (wersja HTML i tekstowa)."""

from __future__ import annotations

import logging
from html import escape

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import connection

from apps.tenant.operations.valuation.pdf import cover_jpeg, property_photo
from apps.tenant.operations.notifications.client_mail import (
    _agent_name,
    _color,
    _facts,
    _row,
    public_offer_url,
)

logger = logging.getLogger(__name__)


class _InlineImageEmail(EmailMultiAlternatives):
    """E-mail, w którym zdjęcia są częścią wersji HTML (multipart/related) i pokazują się w treści przez cid."""

    inline_images: dict[int, bytes] = {}

    def message(self, *args, **kwargs):
        msg = super().message(*args, **kwargs)
        for part in msg.iter_parts():
            if part.get_content_type() == "text/html":
                for prop_id, jpeg in self.inline_images.items():
                    part.add_related(
                        jpeg, "image", "jpeg", cid=f"<offer{prop_id}>", filename=f"oferta-{prop_id}.jpg", disposition="inline"
                    )
        return msg


def render(
    client, properties, agent, base_url: str, note: str = "", images: dict[int, bytes] | None = None
) -> tuple[str, str, str]:
    """Zwraca temat, tekst i html wiadomości z listą ofert (images: id oferty na bajty zdjęcia dołączanego do maila)."""
    images = images or {}
    agency = getattr(connection.tenant, "name", "") or "Biuro nieruchomości"
    color = _color()
    office_email = (getattr(connection.tenant, "email", "") or "").strip()
    greeting = f"Dzień dobry {client.first_name}," if client.first_name else "Dzień dobry,"
    count = len(properties)
    subject = (
        f"Oferta dla Ciebie: {properties[0].title}"
        if count == 1
        else f"Wybraliśmy dla Ciebie {count} ofert"
    )
    intro = "Przygotowaliśmy ofertę, która pasuje do Twoich wymagań." if count == 1 else (
        "Przygotowaliśmy oferty, które pasują do Twoich wymagań."
    )

    text = [greeting, "", intro]
    if note:
        text += ["", note]
    blocks = []
    for prop in properties:
        url = public_offer_url(base_url, prop)
        city = getattr(getattr(prop, "location", None), "city", "") or ""
        title = f"{prop.title}, {city}" if city else prop.title
        facts = _facts(prop)
        text += ["", title] + [f"{k}: {v}" for k, v in facts] + [f"Zobacz ofertę: {url}"]
        rows = "".join(_row(k, v) for k, v in facts)
        photo = (
            f'<a href="{escape(url)}"><img src="cid:offer{prop.pk}" alt="{escape(prop.title)}" width="496" '
            'style="display:block;width:100%;max-width:496px;height:auto;border-radius:8px;margin-bottom:12px"></a>'
            if prop.pk in images
            else ""
        )
        blocks.append(
            '<div style="margin:14px 0;padding:16px;border:1px solid #e5e7eb;border-radius:10px">'
            f"{photo}"
            f'<div style="font-size:16px;font-weight:600;margin-bottom:8px">{escape(title)}</div>'
            f'<table role="presentation" cellpadding="0" cellspacing="0">{rows}</table>'
            f'<a href="{escape(url)}" style="display:inline-block;margin-top:12px;padding:9px 16px;'
            f"background:{color};color:#ffffff;text-decoration:none;border-radius:8px;"
            'font-size:14px;font-weight:600">Zobacz ofertę</a></div>'
        )
    text += ["", f"Opiekun: {_agent_name(agent)}"]
    if agent.phone:
        text.append(f"Telefon: {agent.phone}")
    if office_email:
        text.append(f"E-mail biura: {office_email}")
    text += ["", agency]

    note_html = (
        f'<p style="margin:0 0 12px;font-size:14px;white-space:pre-line">{escape(note)}</p>'
        if note
        else ""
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
<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3">{escape(intro)}</h1>
{note_html}{"".join(blocks)}
<div style="margin-top:20px;font-size:14px">
<div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#6b7280">
Twój opiekun</div>
<div style="font-weight:600;margin:4px 0">{escape(_agent_name(agent))}</div>
<table role="presentation" cellpadding="0" cellspacing="0">{phone_row}{email_row}</table></div>
</td></tr></table>
<p style="font-size:12px;color:#9ca3af;margin:14px 0 0">{escape(agency)}</p>
</td></tr></table></body></html>"""
    return subject, "\n".join(text), html


def send_matches_email(client, properties, agent, base_url: str, note: str = "") -> bool:
    """Wysyła klientowi wybrane oferty i zwraca True, jeśli wiadomość wyszła."""
    target = (client.email or "").strip()
    if not target or not properties:
        return False
    office_email = (getattr(connection.tenant, "email", "") or "").strip()
    try:
        images = {}
        for prop in properties:
            jpeg = cover_jpeg(property_photo(prop), 992, 560)
            if jpeg:
                images[prop.pk] = jpeg
        subject, text, html = render(client, properties, agent, base_url, note, images)
        msg = _InlineImageEmail(
            subject,
            text,
            settings.DEFAULT_FROM_EMAIL,
            [target],
            reply_to=[office_email] if office_email else None,
        )
        msg.attach_alternative(html, "text/html")
        # zdjęcia dołączamy do wiadomości (cid), bo adresy z magazynu plików nie są dostępne dla klienta poczty
        msg.inline_images = images
        return bool(msg.send(fail_silently=False))
    except Exception:  # noqa: BLE001 - brak poczty nie może przewracać panelu
        logger.exception("Nie wysłano ofert do klienta %s", client.pk)
        return False
