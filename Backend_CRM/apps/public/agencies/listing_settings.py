"""
Preferencje wyświetlania ofert na stronie biura (ustawia administrator).

Zapisane jako JSON w Agency.listing_settings; brakujące klucze uzupełniają
DEFAULTS, więc nowe opcje nie wymagają migracji danych. `clean_listing_settings`
przepuszcza wyłącznie znane klucze o poprawnym typie i zakresie.
"""

from __future__ import annotations

from copy import deepcopy

# Statusy, które w ogóle mogą być pokazane publicznie (szkic i archiwum nigdy).
PUBLIC_STATUS_CHOICES = ("active", "reserved", "sold", "rented")
ADDRESS_LEVELS = ("offer", "street", "district", "city")
SORT_CHOICES = ("newest", "price_asc", "price_desc", "area_desc")
WATERMARK_KINDS = ("text", "logo", "image")  # image = osobna grafika wgrana przez biuro
WATERMARK_POSITIONS = (
    "top_left", "top_right", "bottom_left", "bottom_right", "center", "tiled",
)

DEFAULTS: dict = {
    # Co widzi odwiedzający
    "show_price": True,
    "show_price_per_m2": True,
    "show_map": True,
    "show_agent": True,
    "show_agent_phone": True,
    "show_agent_email": True,
    "show_documents": True,
    "show_hot_badge": True,
    "show_status_badge": True,   # plakietki „Rezerwacja” / „Sprzedana”
    "show_details": True,        # tabela szczegółów (piętro, rok budowy...)
    "show_features": True,       # ogrzewanie, media, udogodnienia
    # Do jakiej dokładności pokazywać adres (offer = wg ustawień każdej oferty)
    "address_level": "offer",
    # Które statusy oferty są widoczne na stronie
    "public_statuses": ["active", "reserved"],
    "default_sort": "newest",
    # Znak wodny na zdjęciach (kopia z znakiem i bez są trzymane na S3)
    "watermark": {
        "enabled": False,
        "kind": "text",
        "text": "",
        "position": "bottom_right",
        "opacity": 55,    # 10-100 (%)
        "size": 18,       # szerokość znaku w % szerokości zdjęcia (5-60)
        "apply_to_main_only": False,
    },
}

_BOOL_KEYS = tuple(k for k, v in DEFAULTS.items() if isinstance(v, bool))


class ListingSettingsError(ValueError):
    pass


def _clamp(value, low: int, high: int, default: int) -> int:
    try:
        number = int(value)
    except (TypeError, ValueError):
        return default
    return max(low, min(high, number))


def with_defaults(raw: dict | None) -> dict:
    """Ustawienia biura uzupełnione o wartości domyślne (zawsze pełny słownik)."""
    result = deepcopy(DEFAULTS)
    raw = raw if isinstance(raw, dict) else {}
    for key in _BOOL_KEYS:
        if key in raw:
            result[key] = bool(raw[key])
    if raw.get("address_level") in ADDRESS_LEVELS:
        result["address_level"] = raw["address_level"]
    if raw.get("default_sort") in SORT_CHOICES:
        result["default_sort"] = raw["default_sort"]
    if isinstance(raw.get("public_statuses"), list):
        picked = [s for s in PUBLIC_STATUS_CHOICES if s in raw["public_statuses"]]
        result["public_statuses"] = picked or ["active"]

    wm_raw = raw.get("watermark") if isinstance(raw.get("watermark"), dict) else {}
    wm = result["watermark"]
    wm["enabled"] = bool(wm_raw.get("enabled", wm["enabled"]))
    wm["apply_to_main_only"] = bool(wm_raw.get("apply_to_main_only", wm["apply_to_main_only"]))
    if wm_raw.get("kind") in WATERMARK_KINDS:
        wm["kind"] = wm_raw["kind"]
    if isinstance(wm_raw.get("text"), str):
        wm["text"] = wm_raw["text"].strip()[:60]
    if wm_raw.get("position") in WATERMARK_POSITIONS:
        wm["position"] = wm_raw["position"]
    wm["opacity"] = _clamp(wm_raw.get("opacity", wm["opacity"]), 10, 100, wm["opacity"])
    wm["size"] = _clamp(wm_raw.get("size", wm["size"]), 5, 60, wm["size"])
    return result


def clean_listing_settings(incoming) -> dict:
    """Waliduje PATCH od administratora; błędny typ całości -> ListingSettingsError."""
    if not isinstance(incoming, dict):
        raise ListingSettingsError("Ustawienia ofert muszą być obiektem.")
    cleaned = with_defaults(incoming)
    wm = cleaned["watermark"]
    if wm["enabled"] and wm["kind"] == "text" and not wm["text"]:
        raise ListingSettingsError("Podaj tekst znaku wodnego albo wybierz grafikę.")
    return cleaned


def public_flags(raw: dict | None) -> dict:
    """Ustawienia bez znaku wodnego - to trafia do publicznego API biura."""
    data = with_defaults(raw)
    data.pop("watermark", None)
    return data
