"""
Preferencje ofert bieżącego biura (tenanta) dla warstwy tenantowej:
ustawienia widoczności, znak wodny i logo biura.

Ustawienia leżą w schemacie publicznym (Agency.listing_settings, theme_settings);
`connection.tenant` to już załadowany obiekt biura, więc nie robimy dodatkowych zapytań.
"""

from __future__ import annotations

from django.db import connection

from apps.public.agencies.site_config.listing_settings import with_defaults
from apps.tenant.properties.storage import download_stored


def current_tenant():
    return getattr(connection, "tenant", None)


def tenant_listing_settings(tenant=None) -> dict:
    """Pełne ustawienia ofert biura (z domyślnymi wartościami)."""
    tenant = tenant or current_tenant()
    return with_defaults(getattr(tenant, "listing_settings", None))


def tenant_logo_ref(kind: str = "logo", tenant=None) -> str:
    """Referencja grafiki biura w storage: kind = "logo" | "watermark_image"."""
    tenant = tenant or current_tenant()
    theme = getattr(tenant, "theme_settings", None) or {}
    return str(theme.get(f"{kind}_ref") or "")


def tenant_logo_bytes(kind: str = "logo", tenant=None) -> bytes | None:
    ref = tenant_logo_ref(kind, tenant)
    return download_stored(ref) if ref else None


def watermark_config(tenant=None) -> tuple[dict | None, bytes | None]:
    """
    (ustawienia znaku, bajty grafiki) do nakładania na zdjęcia; (None, None) gdy wyłączony.

    Poza żądaniem HTTP (zadania Celery) `connection.tenant` to uproszczony obiekt bez
    ustawień biura - wtedy trzeba przekazać `tenant` (wczytane Agency) jawnie.
    """
    wm = tenant_listing_settings(tenant)["watermark"]
    if not wm["enabled"]:
        return None, None
    source = {"logo": "logo", "image": "watermark_image"}.get(wm["kind"])
    logo = tenant_logo_bytes(source, tenant) if source else None
    if source and not logo:
        return None, None  # wybrana grafika nie jest wgrana
    return wm, logo


def gallery_image_ref(item, settings: dict | None = None) -> str:
    """
    Referencja zdjęcia do pokazania odwiedzającym: kopia ze znakiem (jeśli włączony
    i istnieje), w przeciwnym razie oryginał. CRM zawsze używa oryginału.
    """
    wm = (settings or tenant_listing_settings())["watermark"]
    if (
        wm["enabled"]
        and getattr(item, "watermark_url", "")
        and (not wm["apply_to_main_only"] or item.is_main)
    ):
        return item.watermark_url
    return item.image_url


def _fuzzy(coords):
    """Pin zaokrąglony do ~1 km (poziom dzielnicy)."""
    if not coords:
        return coords
    lng, lat = coords["coordinates"]
    return {"type": "Point", "coordinates": [round(lng, 2), round(lat, 2)]}


def apply_public_prefs(data: dict, prefs: dict) -> dict:
    """
    Nakłada ustawienia widoczności biura na odpowiedź publicznego API.
    Ukryte dane w ogóle nie opuszczają serwera (a nie tylko są chowane w interfejsie).
    """
    if not prefs["show_price"]:
        data["price"] = None
        data["price_pln_calculated"] = None
    data["price_hidden"] = not prefs["show_price"]
    if not prefs["show_hot_badge"]:
        data["is_hot"] = False

    loc = data.get("location")
    if isinstance(loc, dict):
        level = prefs["address_level"]
        if level in {"street", "district", "city"}:
            loc["building_number"] = None
            loc["show_exact_location"] = False
            loc["coordinates"] = _fuzzy(loc.get("coordinates"))
        if level in {"district", "city"}:
            loc["street"] = None
        if level == "city":
            loc["district"] = None
        if not prefs["show_map"]:
            loc["coordinates"] = None

    if "agent" in data:
        agent = data["agent"]
        if not prefs["show_agent"]:
            data["agent"] = None
        elif isinstance(agent, dict):
            if not prefs["show_agent_phone"]:
                agent["phone"] = ""
            if not prefs["show_agent_email"]:
                agent["email"] = ""
    if "documents" in data and not prefs["show_documents"]:
        data["documents"] = []
    if not prefs["show_features"]:
        for key in ("heating", "security", "features", "media"):
            if key in data:
                data[key] = []
    if not prefs["show_details"]:
        for key in ("flat", "house", "plot"):
            if key in data:
                data[key] = None
    return data
