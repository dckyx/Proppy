"""
Zadania Celery: wycena oferty (RCN Geoportal) + synchro portali.
"""

from __future__ import annotations

import logging
import time
from decimal import Decimal

from celery import shared_task
from celery.exceptions import SoftTimeLimitExceeded
from django.utils import timezone
from django_tenants.utils import schema_context

logger = logging.getLogger(__name__)


def _fallback_from_offer(prop) -> tuple[Decimal, Decimal, Decimal, Decimal]:
    """Gdy RCN puste / błąd — estymacja z ceny oferty."""
    area = Decimal(prop.area or 1)
    if area <= 0:
        area = Decimal("1")
    price = Decimal(prop.price_pln_calculated or prop.price or 0)
    base = (price / area) if price > 0 else Decimal("12000")
    avg = (base * Decimal("0.98")).quantize(Decimal("0.01"))
    low = (base * Decimal("0.88")).quantize(Decimal("0.01"))
    high = (base * Decimal("1.12")).quantize(Decimal("0.01"))
    return avg, low, high, avg


def _analyze_rcn(prop, loc, radius: int):
    """
    Analiza RCN wokół oferty (kod ze skryptu autora w operations/rcn.py).
    Moduł importujemy tu, nie na górze pliku — brak biblioteki nie może
    wywrócić całego zadania, tylko zakończyć się estymacją z komunikatem.
    """
    from apps.tenant.operations.valuation.rcn import analyze_address, analyze_around_point

    property_type = prop.property_type or "flat"
    area = float(prop.area) if prop.area else None
    if loc.coordinates:
        return analyze_around_point(
            loc.coordinates.x,
            loc.coordinates.y,
            property_type=property_type,
            radius_m=radius,
            area_m2=area,
        )
    # Brak pinezki — jak w skrypcie: geokodowanie adresu przez ArcGIS.
    return analyze_address(
        loc.city,
        loc.street,
        loc.building_number,
        radius,
        property_type=property_type,
        area_m2=area,
    )


PROPERTY_KIND = {"flat": "Mieszkanie", "house": "Dom", "plot": "Działka"}
TRANSACTION_KIND = {"sale": "sprzedaż", "rent": "wynajem", "lease": "dzierżawa"}
RCN_LAYER_LABEL = {"lokale": "lokale", "budynki": "budynki", "dzialki": "działki"}


def _comparables_payload(analysis) -> list[dict]:
    """Podobne transakcje jako proste słowniki (JSON w bazie + tabela w PDF)."""
    return [
        {
            "date": t.date,
            "address": t.address,
            "area": round(t.area, 1),
            "rooms": t.rooms,
            "floor": t.floor,
            "price": round(t.price),
            "price_m2": round(t.price_m2),
            "distance_m": t.distance_m,
            "market": t.market,
        }
        for t in analysis.transactions
    ]


def _build_report(record, prop, loc, *, agency_name, stats, source, sample_size, radius,
                  comparables, outliers_removed, notes, logos=None, market=None) -> dict:
    """Wszystko, czego potrzebuje PDF — jeden słownik zamiast listy linijek tekstu."""
    area = float(prop.area) if prop.area else None
    price = prop.price_pln_calculated or prop.price
    price_m2 = float(price) / area if price and area else None

    address = ""
    if loc:
        street = f"{loc.street} {loc.building_number}".strip()
        address = ", ".join(x for x in (street, loc.district, loc.city) if x)

    if source.startswith("rcn:"):
        layer = RCN_LAYER_LABEL.get(source.split(":", 1)[1], source)
        summary = (
            f"Na podstawie {sample_size} transakcji z Rejestru Cen Nieruchomości "
            f"(warstwa: {layer}) w promieniu {radius} m od oferty."
        )
    else:
        summary = (
            "Brak transakcji RCN w okolicy. Wartości to szacunek na podstawie "
            "ceny ofertowej (od −12% do +12%)."
        )

    return {
        "id": record.id,
        "agency": agency_name,
        "logo": (logos or {}).get("logo"),
        "generated_at": timezone.localtime().strftime("%d.%m.%Y %H:%M"),
        "property": {
            "title": prop.title,
            "address": address,
            "kind": f"{PROPERTY_KIND.get(prop.property_type, prop.property_type)} · "
                    f"{TRANSACTION_KIND.get(prop.transaction_type, prop.transaction_type)}",
            "area": area,
            "price": float(price) if price else None,
            "price_m2": price_m2,
        },
        "stats": stats,
        "summary": summary,
        "comparables": comparables,
        "outliers_removed": outliers_removed,
        "notes": notes,
        "market": market or {},
    }


def _load_logos(theme: dict) -> dict:
    """Bajty logo biura ze storage; brak pliku = brak logo w PDF."""
    from apps.tenant.properties.storage import download_stored

    ref = theme.get("logo_ref")
    return {"logo": download_stored(ref) if ref else None}


def _execute_valuation(
    record, schema_name: str, agency_name: str, logos: dict | None = None
) -> dict:
    """Właściwa wycena: RCN (z fallbackiem na estymację) -> PDF -> zapis wyniku."""
    from apps.tenant.operations.valuation.pdf import save_valuation_pdf
    from apps.tenant.operations.valuation.rcn import default_radius_for_type

    prop = record.property
    loc = getattr(prop, "location", None)
    radius = default_radius_for_type(prop.property_type or "flat")
    source = "market_estimate"
    sample_size = 0
    outliers_removed = 0
    median = None
    avg = low = high = None
    analysis_note = ""
    comparables: list[dict] = []
    pdf_note = ""
    market: dict = {}

    if loc and (loc.coordinates or loc.city):
        analysis = None
        try:
            analysis = _analyze_rcn(prop, loc, radius)
        except SoftTimeLimitExceeded:
            analysis_note = "Przekroczono limit czasu analizy RCN, użyto szacunku z ceny oferty."
            pdf_note = "Analiza transakcji trwała zbyt długo - wartości oszacowano na podstawie ceny ofertowej."
        except Exception as exc:  # noqa: BLE001 — wycena ma zawsze dać wynik
            logger.exception("Wycena %s: błąd analizy RCN", record.pk)
            analysis_note = f"RCN error: {exc}"[:400]  # tylko w rekordzie, nie w PDF
            pdf_note = "Nie udało się pobrać danych o transakcjach - wartości oszacowano na podstawie ceny ofertowej."

        if analysis and analysis.sample_size > 0:
            avg = analysis.avg_m2
            low = analysis.min_m2
            high = analysis.max_m2
            median = analysis.median_m2
            sample_size = analysis.sample_size
            outliers_removed = analysis.removed_outliers
            source = f"rcn:{analysis.rcn_layer}"
            radius = analysis.radius_m
            comparables = _comparables_payload(analysis)
            market = {
                "history": analysis.price_history or [],
                "scatter": analysis.scatter or [],
                "trend_pct_year": analysis.trend_pct_year,
                "area_effect_pct": analysis.area_effect_pct,
            }
        elif not analysis_note:
            analysis_note = "Brak transakcji RCN w promieniu, użyto szacunku z ceny oferty."
            pdf_note = ""  # to samo mówi już podsumowanie raportu
    else:
        analysis_note = "Brak lokalizacji oferty, użyto szacunku z ceny."
        pdf_note = "Oferta nie ma ustawionej lokalizacji - wartości oszacowano na podstawie ceny ofertowej."

    if avg is None:
        avg, low, high, median = _fallback_from_offer(prop)
        source = "offer_estimate"
        sample_size = 0

    notes = []
    if outliers_removed:
        notes.append(
            f"Z analizy odrzucono {outliers_removed} transakcji: nierealne ceny lub metraż, "
            "udziały ułamkowe, obiekty niemieszkalne oraz, w przypadku działek, grunty zabudowane "
            "(sprzedaż domu lub lokalu zamiast gołego gruntu)."
        )
    if source.startswith("rcn:"):
        notes.append(
            "Średnia i mediana są ważone: największy wpływ mają najnowsze transakcje "
            "(waga spada o połowę co rok), a starsze ceny przeliczono na dzisiejszy poziom "
            "według trendu z okolicy. Ceny skorygowano też o metraż oferty "
            "(mniejszy lokal ma zwykle wyższą cenę za m²). Minimum i maksimum to wartości surowe."
        )
    if pdf_note:
        notes.append(pdf_note)

    report = _build_report(
        record, prop, loc,
        agency_name=agency_name,
        stats={"avg": float(avg), "median": float(median), "min": float(low), "max": float(high)},
        source=source,
        sample_size=sample_size,
        radius=radius,
        comparables=comparables,
        outliers_removed=outliers_removed,
        notes=notes,
        logos=logos,
        market=market,
    )
    save_valuation_pdf(schema_name, prop.id, record.id, report)

    record.average_market_price_m2 = avg
    record.lowest_market_price = low
    record.highest_market_price = high
    record.median_price_m2 = median
    record.sample_size = sample_size
    record.radius_m = radius
    record.pdf_url = f"valuations/{schema_name}/{prop.id}/valuation_{record.id}.pdf"
    record.job_status = "succeeded"
    record.currency = "PLN"
    record.source = source
    record.error_message = analysis_note
    record.comparables = comparables
    record.outliers_removed = outliers_removed
    record.save(
        update_fields=[
            "average_market_price_m2",
            "lowest_market_price",
            "highest_market_price",
            "median_price_m2",
            "sample_size",
            "radius_m",
            "pdf_url",
            "job_status",
            "currency",
            "source",
            "error_message",
            "comparables",
            "outliers_removed",
        ]
    )
    return {
        "ok": True,
        "id": record.id,
        "status": record.job_status,
        "source": source,
        "sample_size": sample_size,
    }


# Wycena nie może trwać w nieskończoność: po 150 s przerywamy analizę RCN
# i korzystamy z estymacji z ceny oferty; po 180 s zadanie jest ubijane.
@shared_task(
    name="operations.run_valuation_job",
    soft_time_limit=150,
    time_limit=180,
)
def run_valuation_job(schema_name: str, valuation_id: int) -> dict:
    """
    Wycena: pending → running → succeeded (albo failed z komunikatem).
    Źródło: RCN (Geoportal) wokół pinu oferty; fallback = estymacja z ceny.
    """
    from apps.tenant.operations.models import ValuationRecord

    with schema_context(schema_name):
        try:
            record = ValuationRecord.objects.select_related(
                "property", "property__location"
            ).get(pk=valuation_id)
        except ValuationRecord.DoesNotExist:
            return {"ok": False, "detail": "missing"}

        record.job_status = "running"
        record.error_message = ""
        record.save(update_fields=["job_status", "error_message"])

        from apps.public.agencies.models import Agency

        agency_row = (
            Agency.objects.filter(schema_name=schema_name)
            .values("name", "theme_settings")
            .first()
            or {}
        )
        agency_name = agency_row.get("name") or ""
        theme = agency_row.get("theme_settings") or {}
        try:
            return _execute_valuation(
                record, schema_name, agency_name, logos=_load_logos(theme)
            )
        except Exception as exc:  # noqa: BLE001 — status nigdy nie może zostać "running"
            logger.exception("Wycena %s nie powiodła się", valuation_id)
            ValuationRecord.objects.filter(pk=valuation_id).update(
                job_status="failed",
                error_message=f"{type(exc).__name__}: {exc}"[:400],
            )
            return {"ok": False, "id": valuation_id, "status": "failed"}


@shared_task(name="operations.run_portal_sync")
def run_portal_sync(schema_name: str, export_id: int) -> dict:
    """Symulacja synchronizacji z portalem (Otodom / OLX)."""
    from apps.tenant.operations.models import PropertyExport

    with schema_context(schema_name):
        try:
            row = PropertyExport.objects.get(pk=export_id)
        except PropertyExport.DoesNotExist:
            return {"ok": False, "detail": "missing"}

        row.status = "syncing"
        row.error_message = ""
        row.save(update_fields=["status", "error_message"])
        time.sleep(0.8)
        row.status = "synced"
        row.last_sync = timezone.now()
        row.external_id = (
            row.external_id
            or f"{row.portal_name.lower()}-{row.property_id}-{row.id}"
        )
        row.save(update_fields=["status", "last_sync", "external_id"])
        return {"ok": True, "id": row.id, "status": row.status}


@shared_task(name="operations.run_rewatermark", soft_time_limit=1500, time_limit=1600)
def run_rewatermark(schema_name: str) -> dict:
    """
    Buduje od nowa kopie zdjęć ze znakiem wodnym według bieżących ustawień biura
    (np. po zmianie tekstu, pozycji albo logo). Oryginały nie są ruszane.
    """
    from apps.tenant.properties.models import PropertyGallery
    from apps.tenant.properties.site_prefs import watermark_config
    from apps.tenant.properties.storage import (
        delete_stored,
        delete_stored_variants,
        download_stored,
        save_watermarked_copy,
    )

    done = failed = 0
    from apps.public.agencies.models import Agency

    with schema_context("public"):
        agency = Agency.objects.filter(schema_name=schema_name).first()
    if agency is None:
        return {"ok": False, "detail": "Nie znaleziono biura."}

    with schema_context(schema_name):
        wm, logo = watermark_config(agency)
        if wm is None:
            return {"ok": False, "detail": "Znak wodny wyłączony lub brak grafiki."}
        for item in PropertyGallery.objects.all().iterator():
            try:
                original = download_stored(item.image_url)
                if not original:
                    failed += 1
                    continue
                old = item.watermark_url
                new = save_watermarked_copy(item.image_url, original, wm, logo)
                if not new:
                    failed += 1
                    continue
                if old and old != new:
                    delete_stored(old)
                    delete_stored_variants(old, item.variants)
                item.watermark_url = new
                item.save(update_fields=["watermark_url"])
                done += 1
            except Exception:  # noqa: BLE001 - jedno złe zdjęcie nie zatrzymuje reszty
                logger.exception("Znak wodny: zdjęcie %s", item.pk)
                failed += 1
    return {"ok": True, "done": done, "failed": failed}


@shared_task(name="operations.send_appointment_reminders")
def send_appointment_reminders() -> dict:
    """Co kilka minut (celery beat): przypomnienia o spotkaniach we wszystkich biurach."""
    from apps.public.agencies.models import Agency
    from apps.tenant.operations.notifications.appointments import send_due_reminders

    total = 0
    schemas = (
        Agency.objects.filter(deleted_at__isnull=True)
        .exclude(schema_name="public")
        .values_list("schema_name", flat=True)
    )
    for schema in schemas:
        try:
            with schema_context(schema):
                total += send_due_reminders()
        except Exception:  # noqa: BLE001 — błąd jednego biura nie blokuje reszty
            logger.exception("Przypomnienia: błąd w schemacie %s", schema)
    return {"sent": total}
