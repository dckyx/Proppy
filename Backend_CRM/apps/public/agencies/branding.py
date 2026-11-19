"""
Logo biura w theme_settings.

W bazie trzymamy stabilne referencje (`logo_ref`, `watermark_image_ref`: s3://… albo
lokalny /media/…); adresy do pobrania (`logo_url`, `watermark_image_url`, `favicon_url`)
liczymy przy odczycie, bo przy prywatnym buckecie to podpisane, wygasające URL-e.

  logo            - jedno logo biura: nagłówek strony, favicon, PDF (i opcjonalnie znak wodny)
  watermark_image - dodatkowa grafika wyłącznie do znaku wodnego na zdjęciach
"""

from __future__ import annotations

LOGO_KINDS = ("logo", "watermark_image")
# Dłuższy TTL niż domyślny (6 dni), bo logo jest na każdej stronie: 7 dni to max SigV4.
LOGO_URL_TTL = 7 * 24 * 3600


def branding_theme(theme: dict | None) -> dict:
    """Kopia theme_settings z aktualnymi adresami logo (i faviconem = logo biura)."""
    from apps.tenant.properties.storage import resolve_media_url

    data = dict(theme or {})
    for kind in LOGO_KINDS:
        ref = data.get(f"{kind}_ref")
        data[f"{kind}_url"] = (
            resolve_media_url(ref, private=False, expires_in=LOGO_URL_TTL) if ref else None
        )
    # Znak biura jest faviconem; pełne logo trafia do nagłówka.
    data["favicon_url"] = data.get("logo_url")
    return data
