"""Dopasowanie klienta do ofert: typ, cena względem budżetu, metraż i lokalizacja."""

from __future__ import annotations

from decimal import Decimal

from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import F, Q
from django.db.models.functions import Coalesce

from apps.tenant.crm.models import Client, ClientPropertyMatch, ClientRequirement
from apps.tenant.properties.models import Property

# wagi kryteriów: liczą się tylko te, które klient podał w wymaganiach, a wynik jest przeliczany do 100
WEIGHT_LOCATION = 30
WEIGHT_PRICE = 35
WEIGHT_AREA = 20
WEIGHT_TYPE = 15

# tolerancja ceny i metrażu: oferta może wychodzić poza przedział o tyle (np. na negocjacje)
TOLERANCE = Decimal("0.15")

# oferta powyżej budżetu nigdy nie dostaje wysokiego wyniku
OVER_BUDGET_SCORE_CAP = 60

# poniżej tego wyniku dopasowanie nie jest zapisywane
MIN_SCORE = 40


def _dec(value) -> Decimal | None:
    if value is None or value == "":
        return None
    return Decimal(str(value))


def _effective_price(prop: Property) -> Decimal | None:
    """Zwraca cenę do dopasowania: wyliczoną w PLN, a jak jej nie ma, to cenę z oferty."""
    return _dec(getattr(prop, "price_pln_calculated", None)) or _dec(prop.price)


def _range_fraction(
    value: Decimal | None, lo: Decimal | None, hi: Decimal | None, over_penalty: float
) -> float:
    """
    Ocena wartości względem przedziału (od 0 do 1).
    W przedziale daje 1. Poza przedziałem ocena spada do 0 na granicy tolerancji,
    a powyżej górnej granicy dodatkowo mnożymy ją przez over_penalty.
    """
    if value is None:
        return 0.3
    if lo is not None and hi is not None and lo > hi:
        lo, hi = hi, lo
    tolerance = float(TOLERANCE)
    if hi is not None and value > hi:
        over = float((value - hi) / hi) if hi > 0 else 1.0
        return max(0.0, 1 - over / tolerance) * over_penalty
    if lo is not None and value < lo:
        under = float((lo - value) / lo) if lo > 0 else 1.0
        return max(0.0, 1 - under / tolerance) * 0.7
    return 1.0


def _named_locations(req: ClientRequirement) -> list[tuple[str, str]]:
    """Zwraca lokalizacje z wymagań jako pary (miasto, dzielnica)."""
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
    """Sprawdza, czy oferta jest w którejś z wybranych lokalizacji."""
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
    """Zwraca obszary z wymagań jako (punkt, promień w km)."""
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
    """Zwraca najlepsze dopasowanie do obszarów: 1 w środku, 0 na brzegu."""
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


def _location_fraction(
    req: ClientRequirement, prop: Property, area_ratio: float | None
) -> float:
    """Ocena lokalizacji (od 0 do 1): wybrane miasto albo dzielnica daje 1, a obszar na mapie od 0,6 do 1."""
    named = _named_locations(req)
    best = 0.0
    if named and _matches_named_location(prop, named):
        best = 1.0
    if area_ratio is not None:
        best = max(best, 0.6 + 0.4 * area_ratio)
    return best


def _score_property(
    req: ClientRequirement, prop: Property, area_ratio: float | None
) -> int:
    """
    Wynik 0-100 policzony tylko z kryteriów, które klient podał.
    Jak nic nie podał, to nie ma za co dawać punktów, więc wynik jest 0.
    """
    price = _effective_price(prop)
    min_p, max_p = _dec(req.min_price), _dec(req.max_price)
    min_a, max_a = _dec(req.min_area), _dec(getattr(req, "max_area", None))

    earned = 0.0
    total = 0

    if req.property_type:
        total += WEIGHT_TYPE
        earned += WEIGHT_TYPE * (1.0 if prop.property_type == req.property_type else 0.0)

    if min_p is not None or max_p is not None:
        total += WEIGHT_PRICE
        earned += WEIGHT_PRICE * _range_fraction(price, min_p, max_p, 0.6)

    if min_a is not None or max_a is not None:
        total += WEIGHT_AREA
        earned += WEIGHT_AREA * _range_fraction(_dec(prop.area), min_a, max_a, 0.6)

    if _named_locations(req) or search_areas(req):
        total += WEIGHT_LOCATION
        earned += WEIGHT_LOCATION * _location_fraction(req, prop, area_ratio)

    if total == 0:
        return 0
    score = int(round(100 * earned / total))
    if max_p is not None and price is not None and price > max_p:
        score = min(score, OVER_BUDGET_SCORE_CAP)
    return max(0, min(100, score))


def run_matching_for_client(client: Client) -> dict:
    """Uruchamia dopasowanie od razu, bez kolejki."""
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

    min_p, max_p = _dec(req.min_price), _dec(req.max_price)
    min_a, max_a = _dec(req.min_area), _dec(getattr(req, "max_area", None))
    areas = search_areas(req)
    named = _named_locations(req)
    if not (req.property_type or min_p or max_p or min_a or max_a or areas or named):
        ClientPropertyMatch.objects.filter(client=client).delete()
        return {
            "status": "completed",
            "created": 0,
            "updated": 0,
            "skipped": 0,
            "detail": "Uzupełnij wymagania (typ, cenę, metraż albo lokalizację), żeby dopasować oferty.",
            "match_ids": [],
        }

    # kupujący dostaje tylko oferty sprzedaży (wynajem i dzierżawa mają inne ceny)
    qs = (
        Property.objects.filter(
            status="active",
            transaction_type="sale",
            deleted_at__isnull=True,
        )
        .select_related("location")
        .annotate(match_price=Coalesce(F("price_pln_calculated"), F("price")))
    )

    if req.property_type:
        qs = qs.filter(property_type=req.property_type)

    # cena i metraż mogą wychodzić poza przedział tylko o tolerancję, reszta jest odrzucana
    if min_p is not None:
        qs = qs.filter(match_price__gte=min_p * (1 - TOLERANCE))
    if max_p is not None:
        qs = qs.filter(match_price__lte=max_p * (1 + TOLERANCE))
    if min_a is not None:
        qs = qs.filter(area__gte=min_a * (1 - TOLERANCE))
    if max_a is not None:
        qs = qs.filter(area__lte=max_a * (1 + TOLERANCE))

    # lokalizacja: oferta musi być w którejś z wybranych lokalizacji albo w promieniu od pinezki
    use_distance = bool(areas)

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
        if score < MIN_SCORE:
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
