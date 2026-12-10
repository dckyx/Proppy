"""Logo biura zapisane w theme_settings."""

from __future__ import annotations

LOGO_KINDS = ("logo", "watermark_image")
# ważność linku jest dłuższa niż domyślne 6 dni, bo logo jest na każdej stronie
LOGO_URL_TTL = 7 * 24 * 3600


def branding_theme(theme: dict | None) -> dict:
    """Zwraca kopię theme_settings z aktualnymi adresami logo (favicon to logo biura)."""
    from apps.tenant.properties.storage import resolve_media_url

    data = dict(theme or {})
    for kind in LOGO_KINDS:
        ref = data.get(f"{kind}_ref")
        data[f"{kind}_url"] = (
            resolve_media_url(ref, private=False, expires_in=LOGO_URL_TTL) if ref else None
        )
    # znak biura służy jako favicon, a pełne logo idzie do nagłówka
    data["favicon_url"] = data.get("logo_url")
    return data


# style wizytówki muszą pokrywać się z SITE_STYLE_IDS we froncie (lib/site/site-styles.ts)
SITE_STYLES = ("classic", "editorial", "minimal", "glass")


def valid_site_style(value) -> bool:
    """Czy wartość to jeden ze znanych stylów strony (pusta oznacza styl domyślny)."""
    return value in (None, "") or value in SITE_STYLES
