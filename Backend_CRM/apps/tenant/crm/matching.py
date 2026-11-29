"""Silnik dopasowań klient ↔ oferty — typ, cena względem budżetu, metraż, lokalizacja."""

from __future__ import annotations

from decimal import Decimal

from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import F, Q
from django.db.models.functions import Coalesce

from apps.tenant.crm.models import Client, ClientPropertyMatch, ClientRequirement
from apps.tenant.properties.models import Property

# Wagi (suma max = 100). Cena ma największy wpływ.
WEIGHT_TYPE = 20
WEIGHT_PRICE = 40
WEIGHT_AREA = 20
WEIGHT_DISTANCE = 20

# Kandydaci: lekko poniżej min / wyraźnie powyżej max (scoring i tak zmiażdży score).
PRICE_SOFT_BELOW = Decimal("0.85")
PRICE_SOFT_ABOVE = Decimal("1.75")

# Powyżej max: twardy sufit całego wyniku (nie da się „uratować” typem/lokalizacją).
OVER_BUDGET_SCORE_CAP = 35


def _dec(value) -> Decimal | None:
    if value is None or value == "":
        return None
    return Decimal(str(value))


def _effective_price(prop: Property) -> Decimal | None:
    """Cena do matchingu: PLN wyliczone, inaczej surowa cena oferty."""
    return _dec(getattr(prop, "price_pln_calculated", None)) or _dec(prop.price)


def _over_max_budget(price: Decimal | None, max_p: Decimal | None) -> bool:
    return price is not None and max_p is not None and price > max_p


def _score_price(
    price: Decimal | None,
    min_p: Decimal | None,
    max_p: Decimal | None,
) -> int:
    """
    Ocena ceny względem budżetu (0–WEIGHT_PRICE).

    Powyżej max_price → drastycznie mało punktów (im dalej, tym bliżej 0).
    W budżecie → wysoki wynik.
    """
    if price is None:
        return 0
    if min_p is None and max_p is None:
        return WEIGHT_PRICE // 3

    lo, hi = min_p, max_p
    if lo is not None and hi is not None and lo > hi:
        lo, hi = hi, lo

    max_pts = WEIGHT_PRICE

    # Powyżej sufitu budżetu — ostre kary (nie zero od razu przy +1 zł).
    if hi is not None and price > hi:
        overshoot = float((price - hi) / hi) if hi > 0 else 1.0
        # 0–10% ponad max → 8…2 pkt; ≥25% ponad max → 0 pkt ceny.
        if overshoot >= 0.25:
            return 0
        return int(round(8 * (1 - overshoot / 0.25)))

    if lo is not None and hi is not None:
        if price < lo:
            if lo <= 0:
                return max_pts
            ratio = float((lo - price) / lo)
            return int(round(max_pts * max(0.4, 1 - min(ratio, 0.6))))
        mid = (lo + hi) / 2
        half = (hi - lo) / 2
        if half <= 0:
            return max_pts
        closeness = 1 - min(float(abs(price - mid) / half), 1.0)
        return int(round(30 + 10 * closeness))

    if hi is not None:
        # Tylko max, price <= hi.
        if hi <= 0:
            return max_pts
        ratio = float(price / hi)
        return int(round(max_pts * (0.7 + 0.3 * min(ratio, 1.0))))

    # Tylko min.
    assert lo is not None
    if price < lo:
        ratio = float((lo - price) / lo) if lo else 1.0
        return int(round(max_pts * max(0.3, 1 - min(ratio, 0.7))))
    ratio = float((price - lo) / lo) if lo else 0.0
    if ratio >= 1.0:
        return 0
    return int(round(max_pts * (1 - ratio)))


def _score_area(
    area: Decimal | None,
    min_a: Decimal | None,
    max_a: Decimal | None,
) -> int:
    """Ocena metrażu (0–WEIGHT_AREA)."""
    if area is None:
        return 4
    if min_a is None and max_a is None:
        return WEIGHT_AREA // 2

    lo, hi = min_a, max_a
    if lo is not None and hi is not None and lo > hi:
        lo, hi = hi, lo

    max_pts = WEIGHT_AREA

    if lo is not None and hi is not None:
        if lo <= area <= hi:
            return max_pts
        width = hi - lo if hi > lo else Decimal("1")
        overshoot = (lo - area) if area < lo else (area - hi)
        ratio = float(overshoot / width)
        if ratio >= 0.4:
            return 0
        return int(round(12 * (1 - ratio / 0.4)))

    if lo is not None:
        if area >= lo:
            return max_pts
        return int(round(max_pts * 0.5))

    assert hi is not None
    if area <= hi:
        return max_pts
    ratio = float((area - hi) / hi) if hi else 1.0
    return 0 if ratio >= 0.3 else int(round(max_pts * (1 - ratio / 0.3)))


def _named_locations(req: ClientRequirement) -> list[tuple[str, str]]:
    """Lokalizacje z wymagań jako pary (miasto, dzielnica) bez rozróżniania wielkości liter."""
    pairs = []
    for item in req.locations or []:
        city = str(item.get("city") or "").strip().casefold()
        district = str(item.get("district") or "").strip().casefold()
        if city:
            pairs.append((city, district))
    return pairs


def _matches_named_location(
    prop: Property, locations: list[tuple[str, str]]
) -> bool:
    """Czy oferta leży w którejś z nazwanych lokalizacji (dzielnica pusta = całe miasto)."""
    location = getattr(prop, "location", None)
    if location is None:
        return False
    city = (location.city or "").strip().casefold()
    district = (location.district or "").strip().casefold()
    return any(
        city == wanted_city and (not wanted_district or district == wanted_district)
        for wanted_city, wanted_district in locations
    )


def search_areas(req: ClientRequirement) -> list[tuple[Point, float]]:
    """Obszary z wymagań jako (punkt, promień km); starsze wymagania mają jeden w search_point."""
    areas: list[tuple[Point, float]] = []
    for item in req.areas or []:
        try:
            areas.append(
                (Point(float(item["lng"]), float(item["lat"]), srid=4326), float(item["radius_km"]))
            )
        except (KeyError, TypeError, ValueError):
            continue
    if not areas and req.search_point and req.radius_km:
        areas.append((req.search_point, float(req.radius_km)))
    return areas


def _area_ratio(areas: list[tuple[Point, float]], prop: Property) -> float | None:
    """Najlepsze dopasowanie do obszarów: 1 w środku, 0 na brzegu, None poza wszystkimi."""
    location = getattr(prop, "location", None)
    point = getattr(location, "coordinates", None)
    if point is None:
        return None
    best: float | None = None
    for center, radius_km in areas:
        distance = _haversine_km(center.y, center.x, point.y, point.x)
        if distance <= radius_km:
            ratio = max(0.0, 1.0 - distance / radius_km)
            best = ratio if best is None else max(best, ratio)
    return best


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    from math import asin, cos, radians, sin, sqrt

    d_lat, d_lng = radians(lat2 - lat1), radians(lng2 - lng1)
    a = sin(d_lat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(d_lng / 2) ** 2
    return 2 * 6371.0 * asin(sqrt(a))


def _score_location(
    req: ClientRequirement, prop: Property, area_ratio: float | None
) -> int:
    """
    Ocena lokalizacji (0–WEIGHT_DISTANCE).

    Pasuje, jeśli oferta jest w nazwanej lokalizacji (pełne punkty) albo w promieniu
    od pinezki (im bliżej, tym więcej). Bierzemy lepszy z dwóch wyników.
    Bez żadnych kryteriów lokalizacji — wynik neutralny.
    """
    named = _named_locations(req)
    use_radius = bool(search_areas(req))
    if not named and not use_radius:
        return WEIGHT_DISTANCE // 2

    best = 0
    if named and _matches_named_location(prop, named):
        best = WEIGHT_DISTANCE
    if use_radius and area_ratio is not None:
        best = max(best, int(round(WEIGHT_DISTANCE * area_ratio)))
    return best


def _score_property(
    req: ClientRequirement, prop: Property, area_ratio: float | None
) -> int:
    """
    Wynik 0–100.
    Powyżej max ceny: niska składowa ceny + twardy sufit całego score
    (nie da się dojść do 90%+ samym typem i lokalizacją).
    """
    price = _effective_price(prop)
    max_p = _dec(req.max_price)
    over_budget = _over_max_budget(price, max_p)

    score = 0

    if req.property_type:
        score += WEIGHT_TYPE if prop.property_type == req.property_type else 0
    else:
        score += WEIGHT_TYPE // 2

    score += _score_price(price, _dec(req.min_price), max_p)

    score += _score_area(
        _dec(prop.area),
        _dec(req.min_area),
        _dec(getattr(req, "max_area", None)),
    )

    score += _score_location(req, prop, area_ratio)

    score = max(0, min(100, score))
    if over_budget:
        score = min(score, OVER_BUDGET_SCORE_CAP)
    return score


def run_matching_for_client(client: Client) -> dict:
    """
    Uruchamia dopasowanie synchronicznie.
    Usuwa stare pary poza nowym wynikiem.
    """
    if not client.is_buyer:
        return {
            "status": "completed",
            "created": 0,
            "updated": 0,
            "skipped": 0,
            "detail": "Dopasowanie jest dostępne tylko dla klientów kupujących.",
            "match_ids": [],
        }

    try:
        req = client.requirements
    except ClientRequirement.DoesNotExist:
        ClientPropertyMatch.objects.filter(client=client).delete()
        return {
            "status": "completed",
            "created": 0,
            "updated": 0,
            "skipped": 0,
            "detail": "Klient nie ma wymagań. Ustaw je przed uruchomieniem dopasowania.",
            "match_ids": [],
        }

    qs = (
        Property.objects.filter(
            status="active",
            deleted_at__isnull=True,
        )
        .select_related("location")
        .annotate(match_price=Coalesce(F("price_pln_calculated"), F("price")))
    )

    if req.property_type:
        qs = qs.filter(property_type=req.property_type)

    min_p = _dec(req.min_price)
    max_p = _dec(req.max_price)
    if min_p is not None:
        qs = qs.filter(match_price__gte=min_p * PRICE_SOFT_BELOW)
    # Powyżej max też wchodzą (do ~+75%), ale ze sparowanym score.
    if max_p is not None:
        qs = qs.filter(match_price__lte=max_p * PRICE_SOFT_ABOVE)

    min_a = _dec(req.min_area)
    max_a = _dec(getattr(req, "max_area", None))
    if min_a is not None:
        qs = qs.filter(area__gte=min_a * Decimal("0.85"))
    if max_a is not None:
        qs = qs.filter(area__lte=max_a * Decimal("1.15"))

    # Lokalizacja: oferta musi być w którejś z nazwanych lokalizacji LUB w promieniu.
    areas = search_areas(req)
    use_distance = bool(areas)
    named = _named_locations(req)

    area_filter = Q()
    for city, district in named:
        in_place = Q(location__city__iexact=city)
        if district:
            in_place &= Q(location__district__iexact=district)
        area_filter |= in_place
    for center, radius_km in areas:
        area_filter |= Q(
            location__coordinates__distance_lte=(center, D(km=radius_km))
        )
    if named or use_distance:
        qs = qs.filter(area_filter)

    created = 0
    updated = 0
    match_ids: list[int] = []
    kept_property_ids: list[int] = []

    for prop in qs:
        area_ratio = _area_ratio(areas, prop) if use_distance else None

        score = _score_property(req, prop, area_ratio)
        # Powyżej budżetu: próg niższy, żeby w ogóle było widać karę w rankingu.
        min_keep = 15 if _over_max_budget(_effective_price(prop), max_p) else 25
        if score < min_keep:
            continue

        obj, was_created = ClientPropertyMatch.objects.update_or_create(
            client=client,
            property=prop,
            defaults={"match_score": score},
        )
        if was_created:
            created += 1
        else:
            updated += 1
        match_ids.append(obj.id)
        kept_property_ids.append(prop.id)

    deleted, _ = (
        ClientPropertyMatch.objects.filter(client=client)
        .exclude(property_id__in=kept_property_ids)
        .delete()
    )

    return {
        "status": "completed",
        "created": created,
        "updated": updated,
        "skipped": 0,
        "removed": deleted,
        "match_ids": match_ids,
    }
