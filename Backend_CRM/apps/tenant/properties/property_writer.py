"""Zapis ofert: tworzenie i aktualizacja oferty z danymi typu, lokalizacją i słownikami."""

from __future__ import annotations

from django.contrib.gis.geos import Point

from apps.tenant.dictionaries.models import (
    AdditionalFeature,
    HeatingType,
    MediaType,
    PropertyMedia,
    SecurityType,
)
from apps.tenant.properties.models import (
    Property,
    PropertyFlat,
    PropertyHouse,
    PropertyLocation,
    PropertyPlot,
)
from apps.tenant.properties.property_serializers import _coords_to_point, _plain_text



def missing_for_activation(prop) -> list[str]:
    """Braki, które blokują wyjście ze szkicu (nazwy pól po polsku)."""
    missing = []
    if not _plain_text(prop.description):
        missing.append("opis")
    if not prop.area:
        missing.append("powierzchnia")
    if not prop.price:
        missing.append("cena")
    location = getattr(prop, "location", None)
    if location is None or not (location.city or "").strip():
        missing.append("miasto")
    return missing


def apply_m2m(prop: Property, data: dict) -> None:
    if "heating" in data:
        prop.heating.set(HeatingType.objects.filter(pk__in=data["heating"] or []))
    if "security" in data:
        prop.security.set(SecurityType.objects.filter(pk__in=data["security"] or []))
    if "features" in data:
        prop.features.set(
            AdditionalFeature.objects.filter(pk__in=data["features"] or [])
        )
    if "media" in data:
        ids = list(data["media"] or [])
        PropertyMedia.objects.filter(property=prop).exclude(media_type_id__in=ids).delete()
        existing = set(
            PropertyMedia.objects.filter(property=prop).values_list(
                "media_type_id", flat=True
            )
        )
        for mid in ids:
            if mid not in existing and MediaType.objects.filter(pk=mid).exists():
                PropertyMedia.objects.create(
                    property=prop,
                    media_type_id=mid,
                    location_status="unknown",
                )


def upsert_location(prop: Property, location: dict | None) -> None:
    if location is None:
        return
    city = (location.get("city") or "").strip()
    if not city:
        return
    point = _coords_to_point(location.get("coordinates"))
    if point is None:
        # Brak pinu — punkt w centrum Polski (pole GIS wymaga współrzędnych)
        point = Point(19.48, 52.069, srid=4326)
    defaults = {
        "city": city[:100],
        "district": (location.get("district") or "")[:100],
        "street": (location.get("street") or "")[:100],
        "building_number": (location.get("building_number") or "")[:20],
        "coordinates": point,
        "show_exact_location": bool(location.get("show_exact_location", False)),
        "show_street": bool(location.get("show_street", True)),
        "show_building_number": bool(location.get("show_building_number", False)),
    }
    PropertyLocation.objects.update_or_create(property=prop, defaults=defaults)


def _num(value, default=0):
    if value is None or value == "":
        return default
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _int(value, default=0):
    if value is None or value == "":
        return default
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def create_typed_property(*, owner, agent, data: dict) -> Property:
    ptype = data["property_type"]
    price = _num(data["price"])
    currency = data.get("currency") or "PLN"
    # Uproszczony przelicznik na PLN (praca inżynierska)
    price_pln = price if currency == "PLN" else price * 4.0

    shared = {
        "owner": owner,
        "agent": agent,
        "property_type": ptype,
        "transaction_type": data["transaction_type"],
        "status": data.get("status") or "draft",
        "title": data["title"],
        "description": data["description"],
        "area": _num(data["area"]),
        "price": price,
        "currency": currency,
        "price_pln_calculated": price_pln,
        "show_owner_contact": bool(data.get("show_owner_contact", False)),
        "key_number": (data.get("key_number") or "")[:50],
    }

    if ptype == "flat":
        d = data.get("flat") or {}
        prop = PropertyFlat.objects.create(
            **shared,
            rooms=_int(d.get("rooms"), 1),
            floor=_int(d.get("floor"), 0),
            total_floors=_int(d.get("total_floors"), 1),
            market_type=d.get("market_type") or "secondary",
            finish_condition=d.get("finish") or "good",
            build_year=d.get("build_year"),
            material="",
            windows="",
            energy_certificate="",
            ownership_form=d.get("ownership") or "full_ownership",
            rent_admin=_num(d.get("rent_admin"), 0),
            deposit=d.get("deposit"),
        )
    elif ptype == "house":
        d = data.get("house") or {}
        prop = PropertyHouse.objects.create(
            **shared,
            plot_area=_num(d.get("plot_area"), 1),
            total_floors=_int(d.get("floors"), 1),
            market_type=d.get("market_type") or "secondary",
            finish_condition=d.get("finish") or "good",
            roof_type=d.get("roof") or "gable",
            build_year=d.get("build_year"),
            material="",
            windows="",
            energy_certificate="",
            building_type=d.get("building_type") or "detached",
            is_recreational=bool(d.get("recreational", False)),
        )
    else:
        d = data.get("plot") or {}
        mpzp = d.get("mpzp")
        wz = d.get("wz")
        prop = PropertyPlot.objects.create(
            **shared,
            plot_type=d.get("plot_type") or "building",
            shape=d.get("shape") or "irregular",
            width=d.get("width"),
            length=d.get("length"),
            road_type=d.get("road_access") or "asphalt",
            has_mpzp=bool(mpzp) and str(mpzp).lower() not in {"nie", "no", "false", "0"},
            has_wz=bool(wz) and str(wz).lower() not in {"nie", "no", "false", "0"},
        )

    apply_m2m(prop, data)
    upsert_location(prop, data.get("location"))
    return prop


def update_typed_property(prop: Property, data: dict) -> Property:
    for field in (
        "transaction_type",
        "title",
        "description",
        "currency",
        "show_owner_contact",
        "key_number",
    ):
        if field in data and data[field] is not None:
            setattr(prop, field, data[field])

    if "area" in data and data["area"] is not None:
        prop.area = _num(data["area"])
    if "price" in data and data["price"] is not None:
        prop.price = _num(data["price"])
        prop.price_pln_calculated = (
            prop.price if prop.currency == "PLN" else prop.price * 4.0
        )

    # Zmiana statusu przez osobny endpoint — tutaj ignorujemy
    if "status" in data and data["status"] and data["status"] == prop.status:
        pass

    prop.save()

    # Multi-table inheritance: Flat/House/Plot dziedziczą po Property.
    # Prefetchowane dziecko ma starą kopię pól rodzica — zwykłe .save()
    # nadpisałoby właśnie zapisany tytuł/cenę. Zapisujemy tylko kolumny dziecka.
    ptype = prop.property_type
    if ptype == "flat" and data.get("flat") is not None:
        flat = getattr(prop, "propertyflat", None)
        if flat:
            d = data["flat"] or {}
            fields: list[str] = []
            if "rooms" in d and d["rooms"] is not None:
                flat.rooms = _int(d["rooms"], flat.rooms)
                fields.append("rooms")
            if "floor" in d and d["floor"] is not None:
                flat.floor = _int(d["floor"], flat.floor)
                fields.append("floor")
            if "total_floors" in d and d["total_floors"] is not None:
                flat.total_floors = _int(d["total_floors"], flat.total_floors)
                fields.append("total_floors")
            if d.get("market_type"):
                flat.market_type = d["market_type"]
                fields.append("market_type")
            if d.get("finish"):
                flat.finish_condition = d["finish"]
                fields.append("finish_condition")
            if "build_year" in d:
                flat.build_year = d["build_year"]
                fields.append("build_year")
            if d.get("ownership"):
                flat.ownership_form = d["ownership"]
                fields.append("ownership_form")
            if "rent_admin" in d and d["rent_admin"] is not None:
                flat.rent_admin = _num(d["rent_admin"])
                fields.append("rent_admin")
            if "deposit" in d:
                flat.deposit = d["deposit"]
                fields.append("deposit")
            if fields:
                flat.save(update_fields=fields)
    elif ptype == "house" and data.get("house") is not None:
        house = getattr(prop, "propertyhouse", None)
        if house:
            d = data["house"] or {}
            fields = []
            if "plot_area" in d and d["plot_area"] is not None:
                house.plot_area = _num(d["plot_area"])
                fields.append("plot_area")
            if "floors" in d and d["floors"] is not None:
                house.total_floors = _int(d["floors"], house.total_floors)
                fields.append("total_floors")
            if d.get("finish"):
                house.finish_condition = d["finish"]
                fields.append("finish_condition")
            if d.get("roof"):
                house.roof_type = d["roof"]
                fields.append("roof_type")
            if "build_year" in d:
                house.build_year = d["build_year"]
                fields.append("build_year")
            if d.get("building_type"):
                house.building_type = d["building_type"]
                fields.append("building_type")
            if "recreational" in d and d["recreational"] is not None:
                house.is_recreational = bool(d["recreational"])
                fields.append("is_recreational")
            if fields:
                house.save(update_fields=fields)
    elif ptype == "plot" and data.get("plot") is not None:
        plot = getattr(prop, "propertyplot", None)
        if plot:
            d = data["plot"] or {}
            fields = []
            if d.get("plot_type"):
                plot.plot_type = d["plot_type"]
                fields.append("plot_type")
            if d.get("shape"):
                plot.shape = d["shape"]
                fields.append("shape")
            if d.get("road_access"):
                plot.road_type = d["road_access"]
                fields.append("road_type")
            if "width" in d:
                plot.width = d["width"]
                fields.append("width")
            if "length" in d:
                plot.length = d["length"]
                fields.append("length")
            if "mpzp" in d:
                mpzp = d["mpzp"]
                plot.has_mpzp = bool(mpzp) and str(mpzp).lower() not in {
                    "nie",
                    "no",
                    "false",
                    "0",
                    "",
                }
                fields.append("has_mpzp")
            if "wz" in d:
                wz = d["wz"]
                plot.has_wz = bool(wz) and str(wz).lower() not in {
                    "nie",
                    "no",
                    "false",
                    "0",
                    "",
                }
                fields.append("has_wz")
            if fields:
                plot.save(update_fields=fields)

    apply_m2m(prop, data)
    if "location" in data:
        upsert_location(prop, data.get("location"))
    return prop
