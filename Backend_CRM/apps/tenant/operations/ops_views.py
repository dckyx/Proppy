"""Widoki CRM: powiadomienia, audyt, ustawienia biura."""

from __future__ import annotations

import logging

from django.db import connection
from django_tenants.utils import schema_context
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.public.agencies.site_config.branding import LOGO_KINDS, branding_theme
from apps.public.agencies.site_config.listing_settings import (
    ListingSettingsError,
    clean_listing_settings,
    with_defaults,
)
from apps.public.agencies.models import Agency
from apps.public.agencies.site_config.site_layout import SiteLayoutError, clean_site_layout
from apps.tenant.operations.crm_serializers import (
    AuditLogSerializer,
    NotificationSerializer,
)
from apps.tenant.operations.models import AuditLog, Notification
from apps.tenant.operations.notify import mark_notification_read
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin
from apps.tenant.properties.storage import delete_stored, delete_stored_variants, save_upload

logger = logging.getLogger(__name__)


def _require_admin(request):
    if not user_is_admin(request.user):
        return Response(
            {"detail": "Tylko administrator biura."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


class NotificationListView(CrmAuthMixin, APIView):
    """Lista powiadomień bieżącego użytkownika."""

    def get(self, request):
        qs = Notification.objects.filter(user=request.user).order_by("-id")
        is_read = request.query_params.get("is_read")
        if is_read in {"1", "true", "True"}:
            qs = qs.filter(is_read=True)
        elif is_read in {"0", "false", "False"}:
            qs = qs.filter(is_read=False)
        type_filter = (request.query_params.get("type") or "").strip()
        if type_filter:
            qs = qs.filter(type=type_filter)
        rows = list(qs[:100])
        return Response(
            {
                "results": NotificationSerializer(rows, many=True).data,
                "count": len(rows),
            }
        )


class NotificationUnreadCountView(CrmAuthMixin, APIView):
    def get(self, request):
        count = Notification.objects.filter(
            user=request.user, is_read=False
        ).count()
        return Response({"count": count})


class NotificationReadView(CrmAuthMixin, APIView):
    def post(self, request, pk):
        row = Notification.objects.filter(pk=pk, user=request.user).first()
        if not row:
            return Response({"detail": "Nie znaleziono."}, status=404)
        mark_notification_read(row)
        return Response(NotificationSerializer(row).data)


class NotificationReadAllView(CrmAuthMixin, APIView):
    def post(self, request):
        from django.utils import timezone

        updated = Notification.objects.filter(
            user=request.user, is_read=False
        ).update(is_read=True, read_at=timezone.now())
        return Response({"updated": updated})


class AuditLogListView(CrmAuthMixin, APIView):
    """Dziennik audytu — tylko admin + WebAuthn step-up."""

    def get(self, request):
        denied = _require_admin(request)
        if denied:
            return denied
        qs = AuditLog.objects.select_related("user").order_by("-id")
        entity_type = (request.query_params.get("entity_type") or "").strip()
        if entity_type:
            qs = qs.filter(entity_type__iexact=entity_type)
        entity_id = request.query_params.get("entity_id")
        if entity_id and str(entity_id).isdigit():
            qs = qs.filter(entity_id=int(entity_id))
        user_id = request.query_params.get("user")
        if user_id and str(user_id).isdigit():
            qs = qs.filter(user_id=int(user_id))
        rows = list(qs[:200])
        return Response(
            {
                "results": AuditLogSerializer(rows, many=True).data,
                "count": len(rows),
            }
        )


class AuditLogDetailView(CrmAuthMixin, APIView):
    def get(self, request, pk):
        denied = _require_admin(request)
        if denied:
            return denied
        row = AuditLog.objects.select_related("user").filter(pk=pk).first()
        if not row:
            return Response({"detail": "Nie znaleziono."}, status=404)
        return Response(AuditLogSerializer(row).data)


NOT_FOUND_AGENCY = {"detail": "Nie znaleziono biura."}
SYSTEM_SCHEMAS = {"public", "tiger", "tiger_data", "topology"}


def _tenant_schema(request) -> str | None:
    """Schemat bieżącego biura (None dla schematów systemowych)."""
    tenant = getattr(request, "tenant", None)
    schema = getattr(tenant, "schema_name", None) or getattr(connection, "schema_name", None)
    return None if not schema or schema in SYSTEM_SCHEMAS else schema


def _active_agency(schema: str | None):
    """Biuro (z puli publicznej) po schemacie; None, gdy brak albo usunięte."""
    if not schema:
        return None
    with schema_context("public"):
        return Agency.objects.filter(schema_name=schema, deleted_at__isnull=True).first()


SOCIAL_KEYS = ("facebook", "instagram", "linkedin", "youtube", "tiktok", "x")


class AgencySettingsView(CrmAuthMixin, APIView):
    """
    GET/PATCH ustawień biura (theme, SEO, kontakt).
    Zapis w schemacie publicznym (django-tenants Agency).
    """

    def _agency(self, request) -> Agency | None:
        return _active_agency(_tenant_schema(request))

    def _payload(self, agency: Agency) -> dict:
        return {
            "id": agency.id,
            "schema_name": agency.schema_name,
            "name": agency.name,
            "nip": agency.nip or "",
            "email": agency.email or "",
            "phone": agency.phone or "",
            "address": agency.address or "",
            "social_links": agency.social_links or {},
            "theme_settings": branding_theme(agency.theme_settings),
            "seo_metadata": agency.seo_metadata or {},
            "site_layout": agency.site_layout or {},
            "listing_settings": with_defaults(agency.listing_settings),
        }

    def get(self, request):
        denied = _require_admin(request)
        if denied:
            return denied
        agency = self._agency(request)
        if not agency:
            return Response(NOT_FOUND_AGENCY, status=404)
        return Response(self._payload(agency))

    def patch(self, request):
        denied = _require_admin(request)
        if denied:
            return denied
        schema = _tenant_schema(request)
        if not schema:
            return Response(NOT_FOUND_AGENCY, status=404)

        data = request.data if isinstance(request.data, dict) else {}

        # Walidacja układu strony przed zapisem (edytor wizualny).
        site_layout = None
        if "site_layout" in data:
            try:
                site_layout = clean_site_layout(data["site_layout"])
            except SiteLayoutError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        listing = None
        if "listing_settings" in data:
            try:
                listing = clean_listing_settings(data["listing_settings"])
            except ListingSettingsError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        with schema_context("public"):
            agency = Agency.objects.filter(
                schema_name=schema, deleted_at__isnull=True
            ).first()
            if not agency:
                return Response(NOT_FOUND_AGENCY, status=404)

            for field in ("name", "nip", "email", "phone"):
                if field in data and data[field] is not None:
                    setattr(agency, field, str(data[field]).strip())
            if "address" in data and data["address"] is not None:
                agency.address = str(data["address"]).strip()[:255]
            if "social_links" in data and isinstance(data["social_links"], dict):
                links = {}
                for key in SOCIAL_KEYS:
                    url = str(data["social_links"].get(key) or "").strip()[:300]
                    if url and not url.lower().startswith(("http://", "https://")):
                        return Response(
                            {"detail": f"Link „{key}” musi zaczynać się od http:// lub https://."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    if url:
                        links[key] = url
                agency.social_links = links

            if "theme_settings" in data and isinstance(data["theme_settings"], dict):
                merged = dict(agency.theme_settings or {})
                # Logo zmieniamy tylko endpointem /agency/branding/ (pliki, nie URL-e).
                incoming = {
                    k: v
                    for k, v in data["theme_settings"].items()
                    if k not in LOGO_PROTECTED_KEYS
                }
                merged.update(incoming)
                agency.theme_settings = merged

            rebuild_wm = False
            if listing is not None:
                src = {"logo": "logo_ref", "image": "watermark_image_ref"}.get(
                    listing["watermark"]["kind"]
                )
                if listing["watermark"]["enabled"] and src:
                    if not (agency.theme_settings or {}).get(src):
                        return Response(
                            {"detail": "Najpierw wgraj grafikę wybraną jako znak wodny."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                previous_wm = with_defaults(agency.listing_settings)["watermark"]
                agency.listing_settings = listing
                # Zmieniony znak wodny (tekst, położenie, grafika, włączenie) - kopie zdjęć
                # są już nieaktualne, więc budujemy je od nowa w tle.
                rebuild_wm = listing["watermark"]["enabled"] and listing["watermark"] != previous_wm

            if "seo_metadata" in data and isinstance(data["seo_metadata"], dict):
                merged = dict(agency.seo_metadata or {})
                merged.update(data["seo_metadata"])
                agency.seo_metadata = merged

            if site_layout is not None:
                agency.site_layout = site_layout

            agency.save()
            payload = self._payload(agency)
        if rebuild_wm:
            _queue_rewatermark(schema)

        return Response(payload)


LOGO_PROTECTED_KEYS = {
    "logo_ref", "watermark_image_ref", "logo_url", "watermark_image_url", "favicon_url",
}
LOGO_MAX_BYTES = 5 * 1024 * 1024
LOGO_MIME = {"image/png", "image/jpeg", "image/webp"}


def _queue_rewatermark(schema: str) -> None:
    from apps.tenant.operations.tasks import run_rewatermark

    try:
        run_rewatermark.delay(schema)
    except Exception:  # noqa: BLE001 - brak brokera nie może psuć zapisu ustawień
        logger.warning("Nie udało się zakolejkować zadania znaku wodnego", exc_info=True)


def _refresh_watermarks_if_used(schema: str, agency, kind: str) -> None:
    """Zmieniono grafikę, której używa znak wodny - kopie zdjęć trzeba zbudować od nowa."""
    wm = with_defaults(agency.listing_settings)["watermark"]
    used = {"logo": "logo", "watermark_image": "image"}[kind]
    if wm["enabled"] and wm["kind"] == used:
        _queue_rewatermark(schema)


class AgencyBrandingView(CrmAuthMixin, APIView):
    """
    POST (multipart: kind=logo|watermark_image, file) - wgranie logo; DELETE ?kind=... - usunięcie.
    Tylko administrator. Plik ląduje w storage biura (S3), w bazie zostaje referencja.
    """

    def _schema(self, request):
        return _tenant_schema(request)

    def _respond(self, schema):
        agency = _active_agency(schema)
        if not agency:
            return Response(NOT_FOUND_AGENCY, status=404)
        return Response({"theme_settings": branding_theme(agency.theme_settings)})

    def post(self, request):
        denied = _require_admin(request)
        if denied:
            return denied
        schema = self._schema(request)
        if not schema:
            return Response(NOT_FOUND_AGENCY, status=404)
        kind = (request.data.get("kind") or "").strip()
        if kind not in LOGO_KINDS:
            return Response({"detail": "kind: logo albo watermark_image."}, status=400)
        uploaded = request.FILES.get("file")
        remove_white = str(request.data.get("remove_white") or "").lower() in ("1", "true", "yes")
        ref_key = f"{kind}_ref"

        from io import BytesIO

        from PIL import Image

        if uploaded:
            if uploaded.size > LOGO_MAX_BYTES:
                return Response({"detail": "Grafika może mieć do 5 MB."}, status=400)
            raw = uploaded.read()
            name = uploaded.name
        elif remove_white:
            # Bez pliku: obróbka grafiki już wgranej (np. po fakcie usuwamy białe tło).
            current = _active_agency(schema)
            ref = ((current.theme_settings or {}).get(ref_key) if current else "") or ""
            from apps.tenant.properties.storage import download_stored

            raw = download_stored(ref) if ref else None
            if not raw:
                return Response({"detail": "Najpierw wgraj grafikę."}, status=400)
            name = f"{kind}.png"
        else:
            return Response({"detail": "Dołącz plik."}, status=400)

        try:
            image = Image.open(BytesIO(raw))
            image.load()
        except Exception:  # noqa: BLE001
            return Response({"detail": "To nie jest poprawny obraz (PNG, JPG lub WebP)."}, status=400)
        mime = Image.MIME.get(image.format or "", "")
        if mime not in LOGO_MIME:
            return Response({"detail": "Dozwolone formaty: PNG, JPG, WebP."}, status=400)

        if remove_white:
            from apps.tenant.properties.watermark import remove_white_background

            try:
                raw = remove_white_background(raw)
            except Exception:  # noqa: BLE001
                return Response({"detail": "Nie udało się usunąć tła z tej grafiki."}, status=400)
            mime, name = "image/png", f"{kind}.png"

        from django.core.files.uploadedfile import SimpleUploadedFile

        saved = save_upload(
            request,
            SimpleUploadedFile(name, raw, content_type=mime),
            folder="branding",
            kind="gallery",  # walidacja obrazów + SDR/sRGB; warianty niepotrzebne, ale niegroźne
        )
        # Logo nie potrzebuje wariantów WebP z potoku galerii - zostaje jeden plik.
        delete_stored_variants(saved["url"], saved["variants"])
        with schema_context("public"):
            agency = Agency.objects.filter(schema_name=schema, deleted_at__isnull=True).first()
            if not agency:
                return Response(NOT_FOUND_AGENCY, status=404)
            theme = dict(agency.theme_settings or {})
            old = theme.get(ref_key)
            theme[ref_key] = saved["url"]
            agency.theme_settings = theme
            agency.save(update_fields=["theme_settings"])
            _refresh_watermarks_if_used(schema, agency, kind)
        if old:
            delete_stored(old)
        return self._respond(schema)

    def delete(self, request):
        denied = _require_admin(request)
        if denied:
            return denied
        schema = self._schema(request)
        if not schema:
            return Response(NOT_FOUND_AGENCY, status=404)
        kind = (request.query_params.get("kind") or "").strip()
        if kind not in LOGO_KINDS:
            return Response({"detail": "kind: logo albo watermark_image."}, status=400)
        with schema_context("public"):
            agency = Agency.objects.filter(schema_name=schema, deleted_at__isnull=True).first()
            if not agency:
                return Response(NOT_FOUND_AGENCY, status=404)
            theme = dict(agency.theme_settings or {})
            old = theme.pop(f"{kind}_ref", None)
            agency.theme_settings = theme
            # Znak wodny z usuniętej grafiki nie ma sensu - wyłączamy go.
            wm_kind = {"logo": "logo", "watermark_image": "image"}[kind]
            listing = with_defaults(agency.listing_settings)
            if listing["watermark"]["kind"] == wm_kind and listing["watermark"]["enabled"]:
                listing["watermark"]["enabled"] = False
                agency.listing_settings = listing
            agency.save()
        if old:
            delete_stored(old)
        return self._respond(schema)


class RewatermarkView(CrmAuthMixin, APIView):
    """Nakłada aktualny znak wodny na wszystkie istniejące zdjęcia ofert (zadanie w tle)."""

    def post(self, request):
        denied = _require_admin(request)
        if denied:
            return denied
        from apps.tenant.operations.tasks import run_rewatermark

        schema = _tenant_schema(request)
        if not schema:
            return Response(NOT_FOUND_AGENCY, status=404)
        from apps.tenant.properties.models import PropertyGallery
        from apps.tenant.properties.site_prefs import watermark_config

        wm, _ = watermark_config()
        if wm is None:
            return Response(
                {"detail": "Znak wodny jest wyłączony albo nie wgrano wybranej grafiki - zapisz ustawienia i spróbuj ponownie."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        run_rewatermark.delay(schema)
        return Response(
            {"queued": True, "photos": PropertyGallery.objects.count()},
            status=status.HTTP_202_ACCEPTED,
        )
