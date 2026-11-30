"""PDF z listą ofert dopasowanych do klienta: zdjęcie główne, cena i parametry każdej oferty."""

from __future__ import annotations

from decimal import Decimal
from io import BytesIO

from django.db import connection
from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from apps.tenant.operations.notifications.client_mail import public_offer_url
from apps.tenant.operations.valuation.pdf import (
    ACCENT,
    LINE,
    MUTED,
    PRIMARY,
    SOFT,
    _fonts,
    _scrub,
    _styles,
    pdf_filename,
    photo_flowable,
    property_photo,
    title_band,
)

PHOTO_W = 60 * mm
PHOTO_H = 42 * mm
KIND = {"flat": "Mieszkanie", "house": "Dom", "plot": "Działka"}


def _footer(agency: str):
    regular, _ = _fonts()

    def draw(canvas, doc):
        canvas.saveState()
        canvas.setFont(regular, 7.5)
        canvas.setFillColor(MUTED)
        canvas.setStrokeColor(LINE)
        canvas.line(doc.leftMargin, 13 * mm, A4[0] - doc.rightMargin, 13 * mm)
        canvas.drawString(doc.leftMargin, 9 * mm, agency)
        canvas.drawRightString(A4[0] - doc.rightMargin, 9 * mm, f"Strona {doc.page}")
        canvas.restoreState()

    return draw


def _money(value, currency: str) -> str:
    amount = f"{Decimal(value):,.0f}".replace(",", " ")
    return f"{amount} {currency}"


def _chips(prop) -> str:
    """Zwraca parametry oferty w jednej linii: typ, metraż, pokoje, cena za m²."""
    parts = [KIND.get(prop.property_type, prop.property_type)]
    if prop.area:
        parts.append(f"{Decimal(prop.area):.0f} m²")
    flat = getattr(prop, "propertyflat", None)
    if flat is not None and flat.rooms:
        parts.append(f"{flat.rooms} pok.")
    if prop.area and prop.price and prop.currency == "PLN":
        parts.append(f"{_money(Decimal(prop.price) / Decimal(prop.area), 'zł')}/m²")
    return "  ·  ".join(parts)


def _offer_card(prop, base_url: str, st: dict, width: float, index: int):
    _, bold = _fonts()
    city = getattr(getattr(prop, "location", None), "city", "") or ""
    district = getattr(getattr(prop, "location", None), "district", "") or ""
    place = ", ".join(x for x in (district, city) if x)
    url = public_offer_url(base_url, prop)

    title = ParagraphStyle("c_title", parent=st["base"], fontName=bold, fontSize=12.5, leading=16, textColor=PRIMARY)
    price = ParagraphStyle("c_price", parent=st["base"], fontName=bold, fontSize=16, leading=20,
                           textColor=colors.HexColor("#8a6a2f"), spaceBefore=4)
    chips = ParagraphStyle("c_chips", parent=st["base"], fontSize=9, leading=13, textColor=MUTED, spaceBefore=3)
    link = ParagraphStyle("c_link", parent=st["small"], fontSize=8, spaceBefore=6, textColor=PRIMARY)

    details = [
        Paragraph(f"{index}. {prop.title}", title),
        Paragraph(place, st["small"]) if place else Spacer(1, 0),
        Paragraph(_money(prop.price, prop.currency) if prop.price is not None else "Cena do uzgodnienia", price),
        Paragraph(_chips(prop), chips),
        Paragraph(f'<link href="{url}">Zobacz ofertę online: {url}</link>', link),
    ]
    photo = photo_flowable(property_photo(prop), PHOTO_W, PHOTO_H)
    if photo is None:
        photo = Table([[Paragraph("Brak zdjęcia", st["small"])]], colWidths=[PHOTO_W], rowHeights=[PHOTO_H])
        photo.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), SOFT),
                                   ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                                   ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
    gap = 6 * mm
    card = Table([[photo, details]], colWidths=[PHOTO_W + gap, width - PHOTO_W - gap])
    card.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (-1, -1), 0.7, LINE),
                ("ROUNDEDCORNERS", [6, 6, 6, 6]),
                ("LEFTPADDING", (0, 0), (0, 0), 8),
                ("RIGHTPADDING", (0, 0), (0, 0), gap),
                ("LEFTPADDING", (1, 0), (1, 0), 0),
                ("RIGHTPADDING", (1, 0), (1, 0), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    return KeepTogether([card, Spacer(1, 10)])


def matches_pdf_filename(client) -> str:
    """Nazwa pliku: inicjały klienta i data wystawienia, np. oferty_JK_2026-11-30.pdf."""
    return pdf_filename("oferty", client, timezone.localdate())


def build_matches_pdf(client, properties, base_url: str) -> bytes:
    """Składa PDF A4: pas z tytułem i karty ofert ze zdjęciem."""
    agency = getattr(connection.tenant, "name", "") or "Biuro nieruchomości"
    st = _styles()
    buffer = BytesIO()
    name = f"{client.first_name} {client.last_name}".strip()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=20 * mm,
        title=f"Oferty dla klienta {name}".strip(),
        author=agency,
        creator=agency,
        producer=agency,
        subject="Wybrane oferty nieruchomości",
    )
    width = doc.width
    subtitle = f"Przygotowane dla: {name} · {agency} · {timezone.localdate():%d.%m.%Y}"
    story = [title_band("Wybrane oferty nieruchomości", subtitle, st, width), Spacer(1, 14)]
    story += [_offer_card(p, base_url, st, width, i) for i, p in enumerate(properties, 1)]
    doc.build(story, onFirstPage=_footer(agency), onLaterPages=_footer(agency))
    return _scrub(buffer.getvalue())
