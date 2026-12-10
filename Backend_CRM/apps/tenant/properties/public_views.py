"""Publiczne API ofert biura (bez logowania): lista, szczegóły, lead i branding."""

import logging

from apps.public.agencies.domains import canonical_domain, custom_domains
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import Prefetch
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from Backend_CRM.ratelimit import too_many_requests
from Backend_CRM.turnstile import turnstile_failed
from apps.public.agencies.site_config.listing_settings import public_flags
from apps.public.agencies.site_config.branding import branding_theme
from apps.tenant.crm.models import Lead
from apps.tenant.dictionaries.models import PropertyMedia
from apps.tenant.operations.notifications.events import emit, lead_created
from apps.tenant.properties.models import Property, PropertyGallery, PropertyView
from apps.tenant.properties.site_prefs import tenant_listing_settings
from apps.tenant.properties.public_serializers import (
    PropertyDetailSerializer,
    PropertyListSerializer,
)

logger = logging.getLogger(__name__)


def public_statuses() -> set[str]:
    """Zwraca statusy ofert widoczne na stronie (ustawia je administrator biura)."""
    return set(tenant_listing_settings()["public_statuses"])


def public_property_queryset():
    return (
        Property.objects.filter(deleted_at__isnull=True, status__in=public_statuses())
        .select_related("location", "agent", "propertyflat", "propertyhouse", "propertyplot")
        .prefetch_related(
            Prefetch(
                "gallery",
                queryset=PropertyGallery.objects.order_by("order_num", "id"),
            ),
            Prefetch(
                "media_links",
                queryset=PropertyMedia.objects.select_related("media_type"),
            ),
            "documents",
            "heating",
            "security",
            "features",
        )
        .order_by("-id")
    )


class AgencyPublicView(APIView):
    """Zwraca dane biura z bieżącego hosta (nagłówek Host wybiera schemat w django-tenants)."""

    authentication_classes = []
    permission_classes = []

    def get(self, request):
        tenant = getattr(request, "tenant", None)
        if tenant is None or getattr(tenant, "schema_name", None) in {
            "public",
            "tiger",
            "tiger_data",
            "topology",
        }:
            return Response({"detail": "Not a tenant agency."}, status=status.HTTP_404_NOT_FOUND)

        if getattr(tenant, "deleted_at", None):
            return Response({"detail": "Agency unavailable."}, status=status.HTTP_404_NOT_FOUND)

        return Response(
            {
                "id": tenant.id,
                "name": tenant.name,
                "email": tenant.email or "",
                "phone": tenant.phone or "",
                "nip": tenant.nip or "",
                "address": getattr(tenant, "address", "") or "",
                "social_links": getattr(tenant, "social_links", None) or {},
                "theme_settings": {
                    k: v
                    for k, v in branding_theme(tenant.theme_settings).items()
                    if not k.endswith("_ref") and k != "watermark_image_url"  # wewnętrzne ścieżki S3 nie wychodzą na zewnątrz
                },
                "seo_metadata": tenant.seo_metadata or {},
                "site_layout": getattr(tenant, "site_layout", None) or {},
                "listing": public_flags(getattr(tenant, "listing_settings", None)),
                "is_demo": bool(getattr(tenant, "is_demo", False)),
                # false: biuro demonstracyjne, zawieszone albo usunięte (strona dostaje noindex)
                "indexable": not (
                    getattr(tenant, "is_demo", False)
                    or getattr(tenant, "suspended_at", None)
                    or getattr(tenant, "deleted_at", None)
                ),
                # domena klienta: główny adres strony i lista do czyszczenia cache
                "canonical_host": canonical_domain(tenant),
                "custom_domains": custom_domains(tenant),
            }
        )


class TeamPublicView(APIView):
    """Publiczna lista zespołu biura (bez kont SUPERUSER i wyłączonych)."""

    authentication_classes = []
    permission_classes = []

    def get(self, request):
        from django.contrib.auth import get_user_model
        from apps.tenant.users.auth_serializers import UserSerializer

        users = (
            get_user_model()
            .objects.filter(is_active=True, deleted_at__isnull=True, is_superuser=False)
            .order_by("role", "last_name", "first_name", "id")  # admin przed agentami
        )
        return Response(
            [
                {
                    "id": u.id,
                    "first_name": u.first_name,
                    "last_name": u.last_name,
                    "role": u.role,
                    "position": u.position,
                    "photo_url": UserSerializer(u).data["photo_url"],
                    "email": u.email,
                    "phone": u.phone,
                }
                for u in users
                if (u.first_name or u.last_name)
            ]
        )


class PropertyListPublicView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        qs = public_property_queryset()

        # domyślnie tylko aktywne oferty, a status=reserved albo all poszerza listę
        status_param = (request.query_params.get("status") or "active").strip().lower()
        if status_param == "all":
            pass
        elif status_param in public_statuses():
            qs = qs.filter(status=status_param)
        else:
            qs = qs.filter(status="active")

        # ulubione i ostatnio oglądane: ?ids=1,2,3
        ids_param = (request.query_params.get("ids") or "").strip()
        wanted_ids: list[int] = []
        if ids_param:
            wanted_ids = [int(x) for x in ids_param.split(",") if x.strip().isdigit()][:50]
            qs = qs.filter(pk__in=wanted_ids)

        property_type = request.query_params.get("property_type")
        transaction_type = request.query_params.get("transaction_type")
        city = request.query_params.get("city")
        price_min = request.query_params.get("price_min")
        price_max = request.query_params.get("price_max")
        lat = request.query_params.get("lat")
        lng = request.query_params.get("lng")
        radius_km = request.query_params.get("radius_km")

        if property_type:
            qs = qs.filter(property_type=property_type)
        if transaction_type:
            qs = qs.filter(transaction_type=transaction_type)
        if city:
            qs = qs.filter(location__city__icontains=city)
        if price_min:
            try:
                qs = qs.filter(price__gte=float(price_min))
            except ValueError:
                pass
        if price_max:
            try:
                qs = qs.filter(price__lte=float(price_max))
            except ValueError:
                pass

        # szukanie w promieniu od punktu (lng, lat)
        if lat and lng and radius_km:
            try:
                center = Point(float(lng), float(lat), srid=4326)
                km = float(radius_km)
                qs = (
                    qs.filter(location__coordinates__isnull=False)
                    .filter(location__coordinates__distance_lte=(center, D(km=km)))
                    .annotate(distance=Distance("location__coordinates", center))
                    .order_by("distance")
                )
            except (TypeError, ValueError):
                pass

        # sortowanie: ?sort=... albo domyślne z ustawień biura
        if not (lat and lng and radius_km):
            sort = request.query_params.get("sort") or tenant_listing_settings()["default_sort"]
            qs = qs.order_by(
                {
                    "price_asc": "price",
                    "price_desc": "-price",
                    "area_desc": "-area",
                }.get(sort, "-id")
            )

        from apps.tenant.properties.heat import annotate_heat

        results = PropertyListSerializer(annotate_heat(qs), many=True).data
        if wanted_ids:
            order = {pk: i for i, pk in enumerate(wanted_ids)}
            results = sorted(results, key=lambda r: order.get(r["id"], len(order)))
        return Response(
            {
                "count": len(results),
                "next": None,
                "previous": None,
                "results": results,
            }
        )


class PropertyDetailPublicView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request, lookup):
        qs = public_property_queryset()
        property_obj = None

        from apps.tenant.properties.heat import annotate_heat

        qs = annotate_heat(qs)
        if str(lookup).isdigit():
            property_obj = qs.filter(pk=int(lookup)).first()
        else:
            maybe_id = str(lookup).rsplit("-", 1)[-1]
            if maybe_id.isdigit():
                property_obj = qs.filter(pk=int(maybe_id)).first()

        if property_obj is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        return Response(PropertyDetailSerializer(property_obj).data)


class PropertyViewPublicView(APIView):
    """Zlicza wyświetlenie oferty."""

    authentication_classes = []
    permission_classes = []

    def post(self, request, lookup):
        import hashlib
        import random
        import re
        from datetime import timedelta

        from django.conf import settings
        from django.utils import timezone

        limited = too_many_requests(request, "pview", limit=120, window=600)
        if limited:
            return limited
        visitor = str(request.data.get("visitor") or "")
        if not re.fullmatch(r"[A-Za-z0-9-]{16,64}", visitor):
            return Response({"detail": "Nieprawidłowy identyfikator."}, status=400)
        maybe_id = str(lookup).rsplit("-", 1)[-1]
        if not maybe_id.isdigit():
            return Response(status=status.HTTP_404_NOT_FOUND)
        prop = public_property_queryset().filter(pk=int(maybe_id)).first()
        if prop is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        hashed = hashlib.sha256(f"{settings.SECRET_KEY}:{visitor}".encode()).hexdigest()
        PropertyView.objects.get_or_create(
            property=prop, visitor=hashed, day=timezone.localdate()
        )
        # dane starsze niż 25 miesięcy znikają, sprzątamy przy okazji zapisu
        if random.random() < 0.02:
            PropertyView.objects.filter(
                day__lt=timezone.localdate() - timedelta(days=760)
            ).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class LeadCreatePublicView(APIView):
    """Formularz leada ze strony publicznej oferty."""

    authentication_classes = []
    permission_classes = []

    def post(self, request):
        # to publiczny formularz, więc chronimy CRM przed zasypaniem spamem
        limited = too_many_requests(request, "lead", limit=10, window=600)
        if limited:
            return limited
        challenge = turnstile_failed(request)
        if challenge:
            return challenge
        try:
            property_id = int(request.data.get("property"))
        except (TypeError, ValueError):
            property_id = None
        name = str(request.data.get("name") or "").strip()[:255]
        email = str(request.data.get("email") or "").strip()[:254]
        phone = str(request.data.get("phone") or "").strip()[:20]
        message = str(request.data.get("message") or "").strip()[:4000]

        if not property_id or not name:
            return Response(
                {"detail": "Podaj imię oraz ofertę."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not email and not phone:
            return Response(
                {"detail": "Podaj e-mail lub telefon."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if email:
            try:
                validate_email(email)
            except ValidationError:
                return Response(
                    {"detail": "Podaj poprawny adres e-mail."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        prop = public_property_queryset().filter(pk=property_id).first()
        if prop is None:
            return Response(
                {"detail": "Oferta niedostępna."},
                status=status.HTTP_404_NOT_FOUND,
            )

        lead = Lead.objects.create(
            property=prop,
            name=name,
            email=email,
            phone=phone,
            message=message,
            status="new",
        )
        emit(lead_created, lead=lead, source="website")
        return Response(
            {"id": lead.id, "status": lead.status},
            status=status.HTTP_201_CREATED,
        )
