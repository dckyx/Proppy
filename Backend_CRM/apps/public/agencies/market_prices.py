"""Import i odczyt cen rynkowych (średnia cena za m² w miastach, np. z raportów NBP).

Format CSV (nagłówek wymagany, separator `;` lub `,`):
    miasto;rynek;rodzaj;rok;kwartal;cena_m2
    Warszawa;wtorny;transakcyjna;2025;3;16800
"""

from __future__ import annotations

import csv
import io
from decimal import Decimal, InvalidOperation

from django.db import transaction

from .models import MarketPrice

SEGMENT_ALIASES = {
    "primary": "primary", "pierwotny": "primary",
    "secondary": "secondary", "wtorny": "secondary", "wtórny": "secondary",
}
TYPE_ALIASES = {
    "offer": "offer", "ofertowa": "offer", "ofertowe": "offer",
    "transaction": "transaction", "transakcyjna": "transaction", "transakcyjne": "transaction",
}
HEADERS = ["miasto", "rynek", "rodzaj", "rok", "kwartal", "cena_m2"]
MAX_ROWS = 5000


def _norm(text: str) -> str:
    return (text or "").strip().lower().replace("ó", "o").replace("ł", "l")


def parse_csv(text: str) -> tuple[list[dict], list[str]]:
    """Zwraca poprawne wiersze oraz błędy napisane po polsku."""
    text = (text or "").lstrip("﻿")
    if not text.strip():
        return [], ["Plik jest pusty."]
    sample = text.splitlines()[0]
    delimiter = ";" if sample.count(";") >= sample.count(",") else ","
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    rows = [r for r in reader if any(c.strip() for c in r)]
    header = [_norm(c) for c in rows[0]]
    if header != [_norm(h) for h in HEADERS]:
        return [], [f"Nagłówek musi mieć kolumny: {'; '.join(HEADERS)}."]
    body = rows[1:]
    if not body:
        return [], ["Brak wierszy z danymi."]
    if len(body) > MAX_ROWS:
        return [], [f"Za dużo wierszy (max {MAX_ROWS})."]

    out: list[dict] = []
    errors: list[str] = []
    seen: set[tuple] = set()
    for i, r in enumerate(body, start=2):
        if len(r) != len(HEADERS):
            errors.append(f"Wiersz {i}: oczekiwano {len(HEADERS)} kolumn.")
            continue
        city, seg, typ, year, quarter, price = (c.strip() for c in r)
        segment = SEGMENT_ALIASES.get(_norm(seg))
        price_type = TYPE_ALIASES.get(_norm(typ))
        problems = []
        if not city:
            problems.append("brak miasta")
        if segment is None:
            problems.append("rynek: pierwotny lub wtórny")
        if price_type is None:
            problems.append("rodzaj: ofertowa lub transakcyjna")
        try:
            y, q = int(year), int(quarter)
            if not (1990 <= y <= 2100) or q not in (1, 2, 3, 4):
                raise ValueError
        except ValueError:
            y = q = 0
            problems.append("rok/kwartał (1-4)")
        try:
            value = Decimal(price.replace(" ", "").replace(",", "."))
            if not (Decimal("100") <= value <= Decimal("200000")):
                raise InvalidOperation
        except InvalidOperation:
            value = Decimal(0)
            problems.append("cena m² poza zakresem 100-200000")
        if problems:
            errors.append(f"Wiersz {i}: " + ", ".join(problems) + ".")
            continue
        key = (city.lower(), segment, price_type, y, q)
        if key in seen:
            errors.append(f"Wiersz {i}: duplikat ({city} {y}/Q{q}).")
            continue
        seen.add(key)
        out.append(
            dict(city=city, segment=segment, price_type=price_type, year=y, quarter=q, avg_price_m2=value)
        )
    if errors:
        return [], errors[:30]
    return out, []


@transaction.atomic
def import_rows(rows: list[dict], source: str = "NBP") -> tuple[int, int]:
    """Dodaje albo aktualizuje wpis wg klucza (miasto, rynek, rodzaj, rok, kwartał) i zwraca liczbę dodanych i zaktualizowanych."""
    created = updated = 0
    for r in rows:
        key = {k: r[k] for k in ("city", "segment", "price_type", "year", "quarter")}
        existing = MarketPrice.objects.filter(city__iexact=r["city"], **{k: v for k, v in key.items() if k != "city"}).first()
        if existing:
            existing.avg_price_m2 = r["avg_price_m2"]
            existing.source = source
            existing.save()
            updated += 1
        else:
            MarketPrice.objects.create(source=source, **r)
            created += 1
    return created, updated


def series(city: str, segment: str, price_type: str) -> list[dict]:
    qs = MarketPrice.objects.filter(
        city__iexact=city, segment=segment, price_type=price_type
    ).order_by("year", "quarter")
    return [
        {"year": p.year, "quarter": p.quarter, "label": f"{p.year} Q{p.quarter}", "value": float(p.avg_price_m2)}
        for p in qs
    ]
