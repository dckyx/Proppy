"""Raport PDF z wyceny rynkowej (reportlab) i zapis pliku w MEDIA."""

from __future__ import annotations

import logging

from io import BytesIO
from pathlib import Path

from PIL import Image as PilImage

from django.conf import settings
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.charts.lineplots import ScatterPlot
from reportlab.graphics.shapes import Drawing, Line, String
from reportlab.graphics.widgets.markers import makeMarker
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    CondPageBreak,
    KeepTogether,
    Image as PdfImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

logger = logging.getLogger(__name__)


PRIMARY = colors.HexColor("#0c1f1a")
ACCENT = colors.HexColor("#c4a574")
INK = colors.HexColor("#14201c")
MUTED = colors.HexColor("#6b7773")
LINE = colors.HexColor("#d9dedb")
SOFT = colors.HexColor("#f3f1ec")

# czcionki z polskimi znakami, bo zwykły Helvetica ich nie ma
FONT_DIRS = (
    "/usr/share/fonts/truetype/dejavu",
    "/usr/share/fonts/dejavu",
    "/Library/Fonts",
    "/System/Library/Fonts/Supplemental",
)
_FONTS: tuple[str, str] | None = None


def _fonts() -> tuple[str, str]:
    """Rejestruje czcionkę DejaVu Sans (zwykłą i pogrubioną)."""
    global _FONTS
    if _FONTS is not None:
        return _FONTS
    for directory in FONT_DIRS:
        regular = Path(directory) / "DejaVuSans.ttf"
        bold = Path(directory) / "DejaVuSans-Bold.ttf"
        if regular.exists() and bold.exists():
            pdfmetrics.registerFont(TTFont("DejaVuSans", str(regular)))
            pdfmetrics.registerFont(TTFont("DejaVuSans-Bold", str(bold)))
            _FONTS = ("DejaVuSans", "DejaVuSans-Bold")
            return _FONTS
    _FONTS = ("Helvetica", "Helvetica-Bold")
    return _FONTS


def _number(value, digits: int = 0) -> str:
    """Zamienia liczbę na tekst z twardą spacją jako separatorem tysięcy (12345.6 daje '12 346')."""
    if value is None:
        return "-"
    return f"{float(value):,.{digits}f}".replace(",", "\u00a0")


def _zl(value, digits: int = 0) -> str:
    return "-" if value is None else f"{_number(value, digits)}\u00a0zł"


def _styles() -> dict[str, ParagraphStyle]:
    regular, bold = _fonts()
    base = ParagraphStyle("base", fontName=regular, fontSize=9.5, leading=13, textColor=INK)
    return {
        "base": base,
        "title": ParagraphStyle("title", parent=base, fontName=bold, fontSize=19,
                                leading=23, textColor=PRIMARY),
        "subtitle": ParagraphStyle("subtitle", parent=base, fontSize=10, textColor=MUTED),
        "h2": ParagraphStyle("h2", parent=base, fontName=bold, fontSize=11.5, leading=15,
                             textColor=PRIMARY, spaceBefore=14, spaceAfter=6),
        "label": ParagraphStyle("label", parent=base, fontSize=8, textColor=MUTED),
        "tile_value": ParagraphStyle("tile_value", parent=base, fontName=bold, fontSize=14,
                                     leading=18, textColor=PRIMARY, alignment=TA_CENTER),
        "tile_label": ParagraphStyle("tile_label", parent=base, fontSize=8, textColor=MUTED,
                                     alignment=TA_CENTER),
        "small": ParagraphStyle("small", parent=base, fontSize=8, leading=11, textColor=MUTED),
        "cell": ParagraphStyle("cell", parent=base, fontSize=8, leading=10),
        "cell_head": ParagraphStyle("cell_head", parent=base, fontName=bold, fontSize=7.5,
                                    leading=10, textColor=colors.white),
    }


def _logo_flowable(data: bytes | None, max_w: float, max_h: float):
    """Wstawia logo biura jako obrazek dopasowany do ramki (z zachowaniem proporcji)."""
    if not data:
        return None
    try:
        img = PilImage.open(BytesIO(data))
        img.load()
        img = img.convert("RGBA")
        scale = min(max_w / img.width, max_h / img.height)
        png = BytesIO()
        img.save(png, "PNG")
        png.seek(0)
        return PdfImage(png, width=img.width * scale, height=img.height * scale)
    except Exception:  # noqa: BLE001 - uszkodzone logo nie może zepsuć raportu
        logger.warning("Raport PDF: nie udało się wczytać logo", exc_info=True)
        return None


_PL_ASCII = str.maketrans("ąćęłńóśźżĄĆĘŁŃÓŚŹŻ", "acelnoszzACELNOSZZ")


def initials(first_name: str = "", last_name: str = "") -> str:
    """Zwraca inicjały klienta wielkimi literami bez polskich znaków (Jan Kowalski daje JK)."""
    letters = [
        (part.strip()[:1]).translate(_PL_ASCII).upper()
        for part in (first_name or "", last_name or "")
        if part.strip()
    ]
    return "".join(letters) or "XX"


def pdf_filename(prefix: str, client, issued) -> str:
    """Nazwa pliku z inicjałami klienta i datą wystawienia, np. wycena_JK_2026-11-30.pdf."""
    code = initials(getattr(client, "first_name", ""), getattr(client, "last_name", ""))
    return f"{prefix}_{code}_{issued:%Y-%m-%d}.pdf"


def property_photo(prop, width: int = 960) -> bytes | None:
    """Zwraca bajty zdjęcia głównego oferty (a jak żadne nie jest oznaczone, to pierwszego z galerii)."""
    from apps.tenant.properties.storage import download_stored, variant_ref

    image = prop.gallery.order_by("-is_main", "order_num", "id").first()
    if image is None or not image.image_url:
        return None
    refs = []
    if width in (image.variants or []):
        refs.append(variant_ref(image.image_url, width))
    refs.append(image.image_url)
    for ref in refs:
        try:
            data = download_stored(ref)
        except Exception:  # noqa: BLE001 - brak zdjęcia nie może zepsuć raportu
            logger.warning("PDF: nie udało się pobrać zdjęcia %s", ref, exc_info=True)
            data = None
        if not data and ref.startswith("https://"):
            data = _fetch_https_image(ref)
        if data:
            return data
    return None


def _fetch_https_image(url: str, limit: int = 8_000_000) -> bytes | None:
    """Pobiera zdjęcie z adresu https (dane demo mają zdjęcia z zewnętrznych serwisów), z limitem czasu i rozmiaru."""
    import urllib.request

    try:
        with urllib.request.urlopen(url, timeout=5) as resp:  # noqa: S310 - tylko https
            data = resp.read(limit + 1)
    except Exception:  # noqa: BLE001 - brak zdjęcia nie psuje raportu
        logger.warning("PDF: nie udało się pobrać zdjęcia z %s", url, exc_info=True)
        return None
    return data if len(data) <= limit else None


def cover_jpeg(data: bytes | None, width_px: int, height_px: int) -> bytes | None:
    """Przycina zdjęcie do ramki o zadanych wymiarach w pikselach (bez rozciągania) i zwraca JPEG."""
    if not data:
        return None
    try:
        img = PilImage.open(BytesIO(data))
        img.load()
        img = img.convert("RGB")
        target = width_px / height_px
        ratio = img.width / img.height
        if ratio > target:
            new_w = int(img.height * target)
            left = (img.width - new_w) // 2
            img = img.crop((left, 0, left + new_w, img.height))
        else:
            new_h = int(img.width / target)
            top = (img.height - new_h) // 2
            img = img.crop((0, top, img.width, top + new_h))
        img = img.resize((width_px, height_px))
        out = BytesIO()
        img.save(out, "JPEG", quality=85)
        return out.getvalue()
    except Exception:  # noqa: BLE001 - uszkodzone zdjęcie pomijamy
        logger.warning("Nie udało się przetworzyć zdjęcia", exc_info=True)
        return None


def photo_flowable(data: bytes | None, width: float, height: float):
    """Wstawia zdjęcie przycięte do ramki o zadanych wymiarach (bez rozciągania)."""
    px_w = int(width / mm * 8)
    jpeg = cover_jpeg(data, px_w, int(px_w * height / width))
    return PdfImage(BytesIO(jpeg), width=width, height=height) if jpeg else None


def title_band(title: str, subtitle: str, st: dict, width: float) -> Table:
    """Ciemny pas z białym tytułem i złotą linią, wspólny dla raportów PDF."""
    _, bold = _fonts()
    head = ParagraphStyle("band_title", parent=st["base"], fontName=bold, fontSize=20,
                          leading=24, textColor=colors.white)
    sub = ParagraphStyle("band_sub", parent=st["base"], fontSize=9.5, leading=13,
                         textColor=colors.HexColor("#d8e0dc"))
    table = Table([[Paragraph(title, head)], [Paragraph(subtitle, sub)]], colWidths=[width])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PRIMARY),
        ("LEFTPADDING", (0, 0), (-1, -1), 16),
        ("RIGHTPADDING", (0, 0), (-1, -1), 16),
        ("TOPPADDING", (0, 0), (0, 0), 16),
        ("BOTTOMPADDING", (0, 0), (0, 0), 2),
        ("TOPPADDING", (0, 1), (0, 1), 0),
        ("BOTTOMPADDING", (0, 1), (0, 1), 14),
        ("LINEBELOW", (0, -1), (-1, -1), 3, ACCENT),
    ]))
    return table


def _header(report: dict, st: dict, width: float) -> Table:
    """Rysuje nagłówek: logo biura (jeśli jest) i ciemny pas z tytułem raportu."""
    logo = _logo_flowable(report.get("logo"), 62 * mm, 16 * mm)
    agency = report.get("agency") or ""
    sub = " · ".join(p for p in (agency, report.get("generated_at", "")) if p)
    band = title_band("Raport wyceny rynkowej", sub, st, width)
    rows = ([[logo], [Spacer(1, 8)]] if logo else []) + [[band]]
    table = Table(rows, colWidths=[width])
    table.setStyle(TableStyle([
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ("ALIGN", (0, 0), (-1, -1), "LEFT"),
    ]))
    return table


def _offer_section(report: dict, st: dict, width: float):
    """Tabela z danymi oferty, a obok niej zdjęcie główne (jeśli oferta je ma)."""
    photo = photo_flowable(report.get("photo"), 62 * mm, 46 * mm)
    if photo is None:
        return _offer_table(report, st, width)
    gap = 6 * mm
    side = Table([[photo, _offer_table(report, st, width - 62 * mm - gap)]],
                 colWidths=[62 * mm + gap, width - 62 * mm - gap])
    side.setStyle(TableStyle([
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (0, 0), gap),
        ("RIGHTPADDING", (1, 0), (1, 0), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))
    return side


def _offer_table(report: dict, st: dict, width: float) -> Table:
    offer = report["property"]
    rows = [
        ("Oferta", offer.get("title") or "-"),
        ("Adres", offer.get("address") or "-"),
        ("Rodzaj", offer.get("kind") or "-"),
        ("Powierzchnia", f"{_number(offer.get('area'), 1)}\u00a0m²" if offer.get("area") else "-"),
        ("Cena ofertowa", _zl(offer.get("price"))),
        ("Cena ofertowa za m²", _zl(offer.get("price_m2"))),
    ]
    data = [[Paragraph(label, st["label"]), Paragraph(str(value), st["base"])]
            for label, value in rows]
    table = Table(data, colWidths=[width * 0.36, width * 0.64])
    table.setStyle(TableStyle([
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 2),
    ]))
    return table


def _stat_tiles(report: dict, st: dict, width: float) -> Table:
    stats = report["stats"]
    tiles = [("Średnia", stats["avg"]), ("Mediana", stats["median"]),
             ("Minimum", stats["min"]), ("Maksimum", stats["max"])]
    cells = [[
        [Paragraph(f"{_number(value)}\u00a0zł/m²", st["tile_value"]),
         Paragraph(label, st["tile_label"])]
        for label, value in tiles
    ]]
    table = Table(cells, colWidths=[width / 4] * 4)
    table.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), 0.6, LINE),
        ("INNERGRID", (0, 0), (-1, -1), 0.6, LINE),
        ("BACKGROUND", (0, 0), (-1, -1), SOFT),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
    ]))
    return table


def _verdict(report: dict, st: dict) -> Paragraph | None:
    """Zwraca zdanie porównujące cenę oferty ze średnią rynkową sprzedaży."""
    offer_m2 = report["property"].get("price_m2")
    average = report["stats"].get("avg")
    if not offer_m2 or not average:
        return None
    diff = (float(offer_m2) / float(average) - 1) * 100
    if abs(diff) <= 10:
        text, color = "zgodna z rynkiem", "#2f6b3a"
    elif diff > 0:
        text, color = f"{diff:.0f}% powyżej średniej rynkowej", "#9a5b00" if diff <= 25 else "#a32424"
    else:
        text, color = f"{abs(diff):.0f}% poniżej średniej rynkowej", "#1d5a8a"
    return Paragraph(
        f"Cena oferty ({_zl(offer_m2)}/m²) jest <b><font color='{color}'>{text}</font></b> "
        f"(średnia {_zl(average)}/m²).",
        st["base"],
    )


def _comparables_table(report: dict, st: dict, width: float) -> Table | None:
    rows = (report.get("comparables") or [])[:PDF_COMPARABLES_LIMIT]
    if not rows:
        return None
    head = ["Data", "Adres", "Pow. m²", "Pok.", "Piętro", "Cena", "Cena za m²", "Odl."]
    data = [[Paragraph(h, st["cell_head"]) for h in head]]
    for r in rows:
        data.append([
            Paragraph(r.get("date") or "-", st["cell"]),
            Paragraph(r.get("address") or "-", st["cell"]),
            Paragraph(_number(r.get("area"), 1), st["cell"]),
            Paragraph(str(r["rooms"]) if r.get("rooms") else "-", st["cell"]),
            Paragraph(str(r.get("floor") or "-"), st["cell"]),
            Paragraph(_zl(r.get("price")), st["cell"]),
            Paragraph(_zl(r.get("price_m2")), st["cell"]),
            Paragraph(f"{r['distance_m']}\u00a0m" if r.get("distance_m") is not None else "-",
                      st["cell"]),
        ])
    ratios = [0.12, 0.26, 0.09, 0.06, 0.08, 0.15, 0.14, 0.10]
    table = Table(data, colWidths=[width * r for r in ratios], repeatRows=1)
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), PRIMARY),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LINEBELOW", (0, 1), (-1, -1), 0.3, LINE),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
    ]
    style += [("BACKGROUND", (0, i), (-1, i), SOFT) for i in range(2, len(data), 2)]
    table.setStyle(TableStyle(style))
    return table


def _history_chart(report: dict, width: float) -> Drawing | None:
    """Rysuje słupki: mediana zł/m² w kolejnych latach (półroczach) z liczbą transakcji."""
    history = (report.get("market") or {}).get("history") or []
    if len(history) < 2:
        return None
    regular, bold = _fonts()
    height = 62 * mm
    d = Drawing(width, height)
    chart = VerticalBarChart()
    chart.x, chart.y = 38, 28
    chart.width, chart.height = width - 52, height - 50
    values = [r["median"] for r in history]
    chart.data = [values]
    top = max(values)
    low = min(values)
    chart.valueAxis.valueMin = max(0, int(low * 0.6 / 1000) * 1000)
    chart.valueAxis.valueMax = (int(top * 1.12 / 1000) + 1) * 1000
    chart.valueAxis.valueStep = max(1000, (chart.valueAxis.valueMax - chart.valueAxis.valueMin) / 5)
    chart.valueAxis.labels.fontName = regular
    chart.valueAxis.labels.fontSize = 7
    chart.valueAxis.labels.textAnchor = "end"
    chart.valueAxis.labelTextFormat = lambda v: _number(v)
    chart.valueAxis.strokeColor = LINE
    chart.valueAxis.gridStrokeColor = LINE
    chart.valueAxis.visibleGrid = True
    chart.categoryAxis.categoryNames = [r["period"] for r in history]
    chart.categoryAxis.labels.fontName = regular
    chart.categoryAxis.labels.fontSize = 7
    chart.categoryAxis.strokeColor = MUTED
    chart.bars[0].fillColor = PRIMARY
    chart.bars[0].strokeColor = None
    chart.barWidth = 8
    chart.groupSpacing = 6
    chart.barLabelFormat = lambda v: _number(v)
    chart.barLabels.fontName = regular
    chart.barLabels.fontSize = 6.5
    chart.barLabels.nudge = 6
    chart.barLabels.fillColor = INK
    d.add(chart)

    # liczba transakcji pod opisem okresu
    step = chart.width / len(history)
    for i, r in enumerate(history):
        d.add(String(chart.x + step * (i + 0.5), 4, f"n={r['count']}", fontName=regular,
                     fontSize=6, fillColor=MUTED, textAnchor="middle"))
    offer_m2 = report["property"].get("price_m2")
    lo, hi = chart.valueAxis.valueMin, chart.valueAxis.valueMax
    if offer_m2 and lo < offer_m2 < hi:
        y = chart.y + (offer_m2 - lo) / (hi - lo) * chart.height
        d.add(Line(chart.x, y, chart.x + chart.width, y, strokeColor=ACCENT, strokeWidth=1.4,
                   strokeDashArray=[4, 3]))
        d.add(String(chart.x + 4, y + 3, "cena oferty", fontName=bold, fontSize=6.5,
                     fillColor=colors.HexColor("#8a6d3b"), textAnchor="start"))
    return d


def _scatter_chart(report: dict, width: float) -> Drawing | None:
    """Rysuje wykres punktowy: każda transakcja (data, zł/m²) i linia trendu."""
    points = (report.get("market") or {}).get("scatter") or []
    if len(points) < 6:
        return None
    regular, bold = _fonts()
    height = 62 * mm
    d = Drawing(width, height)
    plot = ScatterPlot()
    plot.x, plot.y = 38, 20
    plot.width, plot.height = width - 52, height - 32
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    plot.data = [[(x, y) for x, y in points]]
    plot.lineLabelFormat = None  # bez podpisów przy punktach
    plot.xLabel = plot.yLabel = ""
    plot.strokeColor = None
    plot.lines[0].strokeColor = None
    plot.lines[0].symbol = makeMarker("FilledCircle", size=3.2, fillColor=PRIMARY,
                                      strokeColor=colors.white)
    x_min, x_max = min(xs), max(xs)
    plot.xValueAxis.valueMin = int(x_min)
    plot.xValueAxis.valueMax = int(x_max) + 1
    plot.xValueAxis.valueStep = 1
    plot.xValueAxis.labelTextFormat = lambda v: f"{int(v)}"
    plot.yValueAxis.valueMin = max(0, int(min(ys) * 0.85 / 1000) * 1000)
    plot.yValueAxis.valueMax = (int(max(ys) * 1.08 / 1000) + 1) * 1000
    plot.yValueAxis.valueStep = max(1000, (plot.yValueAxis.valueMax - plot.yValueAxis.valueMin) / 5)
    plot.yValueAxis.labelTextFormat = lambda v: _number(v)
    for axis in (plot.xValueAxis, plot.yValueAxis):
        axis.labels.fontName = regular
        axis.labels.fontSize = 7
        axis.strokeColor = MUTED
    plot.yValueAxis.visibleGrid = True
    plot.yValueAxis.gridStrokeColor = LINE
    d.add(plot)

    # linia trendu to regresja liniowa po wszystkich transakcjach
    n = len(points)
    mx, my = sum(xs) / n, sum(ys) / n
    var = sum((x - mx) ** 2 for x in xs)
    if var > 0:
        slope = sum((x - mx) * (y - my) for x, y in points) / var
        def sx(x): return plot.x + (x - plot.xValueAxis.valueMin) / (plot.xValueAxis.valueMax - plot.xValueAxis.valueMin) * plot.width
        def sy(y): return plot.y + (y - plot.yValueAxis.valueMin) / (plot.yValueAxis.valueMax - plot.yValueAxis.valueMin) * plot.height
        y1, y2 = my + slope * (x_min - mx), my + slope * (x_max - mx)
        lo, hi = plot.yValueAxis.valueMin, plot.yValueAxis.valueMax
        if lo <= y1 <= hi and lo <= y2 <= hi:
            d.add(Line(sx(x_min), sy(y1), sx(x_max), sy(y2), strokeColor=ACCENT, strokeWidth=1.8))
    return d


def _charts_section(report: dict, st: dict, width: float) -> list:
    """Sekcja "Trendy cen": wykres po latach i wykres punktowy. Jak jest za mało danych, to sekcja jest pusta."""
    market = report.get("market") or {}
    history = _history_chart(report, width)
    scatter = _scatter_chart(report, width)
    if not history and not scatter:
        return []
    out: list = [CondPageBreak(75 * mm), Paragraph("Trendy cen w okolicy", st["h2"])]
    trend = market.get("trend_pct_year")
    if trend is not None:
        direction = "wzrosły" if trend > 0 else "spadły"
        out.append(Paragraph(
            f"W analizowanym okresie ceny za m² {direction} średnio o "
            f"<b>{abs(trend):.1f}%</b> rocznie. Starsze transakcje przeliczono do "
            "dzisiejszego poziomu cen.", st["base"]))
        out.append(Spacer(1, 4))
    if history:
        out.append(KeepTogether([
            Paragraph("Mediana ceny za m² w kolejnych okresach (zł/m²)", st["label"]), history]))
    if scatter:
        out += [Spacer(1, 4), KeepTogether([Paragraph(
            "Pojedyncze transakcje w czasie (zł/m², oś pozioma: rok) i linia trendu", st["label"]),
            scatter])]
    effect = market.get("area_effect_pct")
    if effect:
        out.append(Paragraph(
            f"Mniejszy metraż to wyższa cena za m²: przy dwa razy mniejszym lokalu cena za m² "
            f"jest zwykle wyższa o ok. {effect}%. Uwzględniono to w wycenie.", st["small"]))
    return out


# w PDF pokazujemy 8 najbardziej podobnych transakcji (w panelu CRM jest ich 10), żeby raport mieścił się na jednej stronie
PDF_COMPARABLES_LIMIT = 8

SOURCE_NOTE = (
    "Źródło: Rejestr Cen Nieruchomości (Geoportal, mapy.geoportal.gov.pl). "
    "Raport ma charakter informacyjny i nie stanowi operatu szacunkowego."
)


def _footer(report: dict):
    regular, _ = _fonts()

    def draw(canvas, doc):
        canvas.saveState()
        canvas.setFont(regular, 7)
        canvas.setFillColor(MUTED)
        canvas.setStrokeColor(LINE)
        canvas.drawString(doc.leftMargin, 17 * mm, SOURCE_NOTE)
        canvas.line(doc.leftMargin, 13 * mm, A4[0] - doc.rightMargin, 13 * mm)
        canvas.setFont(regular, 7.5)
        label = " · ".join(
            p for p in (report.get("agency"), f"Raport wyceny nr {report.get('id', '')}") if p
        )
        canvas.drawString(doc.leftMargin, 9 * mm, label)
        canvas.drawRightString(A4[0] - doc.rightMargin, 9 * mm, f"Strona {doc.page}")
        canvas.restoreState()

    return draw


# komentarze, które biblioteka zostawia na początku i na końcu pliku, zamieniamy na spacje
_TOOL_MARKERS = (
    b"ReportLab Generated PDF document http://www.reportlab.com",
    b"ReportLab generated PDF document -- digest (http://www.reportlab.com)",
)


def _scrub(data: bytes) -> bytes:
    for marker in _TOOL_MARKERS:
        data = data.replace(marker, b" " * len(marker))
    return data


def build_valuation_pdf(report: dict) -> bytes:
    """Składa raport A4: nagłówek, oferta, statystyki, ocena ceny i podobne transakcje."""
    st = _styles()
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=24 * mm,
        title=f"Raport wyceny nr {report.get('id', '')}",
        author=report.get("agency") or "",
        creator=report.get("agency") or "",
        # reportlab domyślnie wpisuje tu nazwę biblioteki, a my wstawiamy nazwę biura
        producer=report.get("agency") or "",
        subject="Raport wyceny rynkowej",
    )
    width = doc.width

    story: list = [_header(report, st, width), Spacer(1, 10)]

    story += [Paragraph("Wyceniana oferta", st["h2"]), _offer_section(report, st, width)]

    story.append(Paragraph("Ceny rynkowe w okolicy", st["h2"]))
    story.append(_stat_tiles(report, st, width))
    story.append(Spacer(1, 6))
    story.append(Paragraph(report["summary"], st["small"]))

    verdict = _verdict(report, st)
    if verdict:
        story += [Spacer(1, 8), verdict]

    # uwagi są krótkie, więc dajemy je przed tabelą, a tabela może się dzielić na kolejne strony
    notes = report.get("notes") or []
    if notes:
        story.append(Paragraph("Uwagi", st["h2"]))
        story += [Paragraph(f"• {note}", st["small"]) for note in notes]

    story += _charts_section(report, st, width)

    comparables = _comparables_table(report, st, width)
    if comparables:
        # gdy do końca strony zostało mało miejsca, nagłówek tabeli zaczyna nową stronę
        story += [
            CondPageBreak(45 * mm),
            Paragraph("Podobne transakcje w okolicy", st["h2"]),
            comparables,
        ]

    footer = _footer(report)
    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return _scrub(buffer.getvalue())


def valuation_pdf_path(schema_name: str, property_id: int, valuation_id: int) -> Path:
    """Zwraca ścieżkę, pod którą leży plik raportu."""
    return (
        Path(settings.MEDIA_ROOT)
        / "valuations"
        / schema_name
        / str(property_id)
        / f"valuation_{valuation_id}.pdf"
    )


def save_valuation_pdf(
    schema_name: str, property_id: int, valuation_id: int, report: dict
) -> Path:
    """Zapisuje raport PDF na dysku i zwraca ścieżkę do pliku."""
    path = valuation_pdf_path(schema_name, property_id, valuation_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(build_valuation_pdf(report))
    return path
