"""
Walidacja układu strony WWW biura (Agency.site_layout).

Format:
    {
      "pages": {
        "home":    [ {id, type, enabled, props, style}, ... ],
        "offers":  [...],   # strona ofert — własny zestaw modułów
        "about":   [...],
        "team":    [...],
        "contact": [...],
        "privacy": [...]
      },
      "homepage": [...]   # opcjonalny alias pages.home (kompatybilność)
    }

Sprawdzamy strukturę i limity — treść modułów renderuje frontend.

Teksty w props mogą być stringiem (stary format) albo obiektem
{"pl": "...", "en": "..."} — frontend migruje przy odczycie.
"""

from __future__ import annotations

import json

CONTENT_MODULE_TYPES = {"hero", "featured", "text", "image", "stats", "cta", "contact", "team"}
# Moduły działające na wynikach wyszukiwarki — tylko na stronie ofert.
OFFERS_MODULE_TYPES = {"listings", "filters", "map", "hero", "text", "image", "stats", "cta"}
ALLOWED_PAGES = ("home", "offers", "about", "team", "contact", "privacy")
PAGE_MODULE_TYPES = {
    page: (OFFERS_MODULE_TYPES if page == "offers" else CONTENT_MODULE_TYPES)
    for page in ALLOWED_PAGES
}
ALLOWED_STYLE_VALUES = {
    "size": {"small", "medium", "large"},
    "background": {"none", "soft", "primary", "accent", "dark"},
    "padding": {"none", "sm", "md", "lg"},
    "align": {"left", "center"},
    "width": {"narrow", "normal", "full"},
}
MAX_MODULES = 30
MAX_LAYOUT_BYTES = 200_000


class SiteLayoutError(ValueError):
    pass


def _clean_style(raw) -> dict:
    if not isinstance(raw, dict):
        return {}
    style = {}
    for key, allowed in ALLOWED_STYLE_VALUES.items():
        if raw.get(key) in allowed:
            style[key] = raw[key]
    for key in ("rounded", "border"):
        if isinstance(raw.get(key), bool):
            style[key] = raw[key]
    return style


def _clean_modules(homepage, label: str) -> list:
    allowed_types = PAGE_MODULE_TYPES.get(label, CONTENT_MODULE_TYPES)
    if not isinstance(homepage, list):
        raise SiteLayoutError(f"{label} musi być listą modułów.")
    if len(homepage) > MAX_MODULES:
        raise SiteLayoutError(
            f"Strona „{label}” może mieć maksymalnie {MAX_MODULES} modułów."
        )

    modules = []
    seen_ids = set()
    for index, item in enumerate(homepage, start=1):
        if not isinstance(item, dict):
            raise SiteLayoutError(f"{label}: moduł nr {index} ma niepoprawny format.")
        module_id = str(item.get("id") or "").strip()
        module_type = item.get("type")
        if not module_id or module_id in seen_ids:
            raise SiteLayoutError(
                f"{label}: moduł nr {index} ma brakujące lub powtórzone id."
            )
        if module_type not in allowed_types:
            raise SiteLayoutError(
                f"{label}: moduł {module_type!r} jest niedostępny na tej stronie."
            )
        props = item.get("props")
        if not isinstance(props, dict):
            raise SiteLayoutError(f"{label}: moduł nr {index} nie ma treści (props).")
        seen_ids.add(module_id)
        modules.append(
            {
                "id": module_id[:64],
                "type": module_type,
                "enabled": item.get("enabled") is not False,
                "props": props,
                "style": _clean_style(item.get("style")),
            }
        )
    return modules


def clean_site_layout(raw) -> dict:
    """Zwraca oczyszczony układ albo rzuca SiteLayoutError z opisem po polsku."""
    if not isinstance(raw, dict):
        raise SiteLayoutError("site_layout musi być obiektem JSON.")

    pages_raw = raw.get("pages")
    # Stary format: tylko homepage na korzeniu.
    if not isinstance(pages_raw, dict):
        pages_raw = {}
        if "homepage" in raw:
            pages_raw = {"home": raw.get("homepage")}

    pages = {}
    for key in ALLOWED_PAGES:
        if key in pages_raw:
            pages[key] = _clean_modules(pages_raw[key], key)
        elif key == "home" and isinstance(raw.get("homepage"), list):
            pages[key] = _clean_modules(raw["homepage"], "home")
        else:
            pages[key] = []

    # Alias homepage dla starszego klienta / cache.
    cleaned = {"pages": pages, "homepage": pages["home"]}
    size = len(json.dumps(cleaned, ensure_ascii=False).encode("utf-8"))
    if size > MAX_LAYOUT_BYTES:
        raise SiteLayoutError("Układ strony jest zbyt duży (limit 200 kB).")
    return cleaned
