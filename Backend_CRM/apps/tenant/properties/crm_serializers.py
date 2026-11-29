"""Serializery ofert w panelu: lista, szczegóły i zapis."""

from __future__ import annotations

import re

from django.contrib.gis.geos import Point
from django.utils.text import slugify
from rest_framework import serializers

from apps.tenant.properties.heat import heat_score, is_hot_property
from apps.tenant.properties.models import Property
from apps.tenant.properties.public_serializers import (
    PropertyDocumentSerializer,
    PropertyGallerySerializer,
    PropertyLocationSerializer,
    main_gallery_item,
)
from apps.tenant.properties.storage import image_urls, resolve_media_url



STATUS_TRANSITIONS = {
    "draft": {"active", "archived"},
    "active": {"reserved", "archived", "draft"},
    "reserved": {"active", "sold", "rented", "archived"},
    "sold": {"active", "archived"},
    "rented": {"archived", "active"},
    "archived": {"draft"},
}


def _dict_items(qs):
    return [{"id": row.id, "name": row.name} for row in qs]


def _coords_to_point(coords):
    if not coords:
        return None
    if isinstance(coords, dict) and coords.get("type") == "Point":
        lng, lat = coords["coordinates"]
        return Point(float(lng), float(lat), srid=4326)
    return None


class CrmPropertyListSerializer(serializers.ModelSerializer):
    slug = serializers.SerializerMethodField()
    location = PropertyLocationSerializer(read_only=True)
    main_image_url = serializers.SerializerMethodField()
    main_image_srcset = serializers.SerializerMethodField()
    rooms = serializers.SerializerMethodField()
    area = serializers.FloatField()
    price = serializers.FloatField()
    price_pln_calculated = serializers.FloatField()
    owner_name = serializers.SerializerMethodField()
    agent_name = serializers.SerializerMethodField()
    deleted_at = serializers.DateTimeField(read_only=True)
    heat = serializers.SerializerMethodField()
    is_hot = serializers.SerializerMethodField()
    allowed_transitions = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = (
            "id",
            "property_type",
            "transaction_type",
            "status",
            "title",
            "slug",
            "area",
            "price",
            "currency",
            "price_pln_calculated",
            "location",
            "main_image_url",
            "main_image_srcset",
            "rooms",
            "owner_name",
            "agent_name",
            "deleted_at",
            "heat",
            "is_hot",
            "allowed_transitions",
        )

    def get_slug(self, obj):
        base = slugify(obj.title) or "oferta"
        return f"{base}-{obj.id}"

    def get_main_image_url(self, obj):
        main = main_gallery_item(obj)
        return image_urls(main.image_url, main.variants)["medium_url"] if main else None

    def get_main_image_srcset(self, obj):
        main = main_gallery_item(obj)
        return image_urls(main.image_url, main.variants)["srcset"] if main else ""

    def get_rooms(self, obj):
        flat = getattr(obj, "propertyflat", None)
        return flat.rooms if flat else None

    def get_owner_name(self, obj):
        o = obj.owner
        if not o:
            return None
        return f"{o.first_name} {o.last_name}".strip()

    def get_agent_name(self, obj):
        a = obj.agent
        if not a:
            return None
        return f"{a.first_name} {a.last_name}".strip() or a.email

    def get_heat(self, obj):
        return heat_score(obj)

    def get_is_hot(self, obj):
        return is_hot_property(obj)

    def get_allowed_transitions(self, obj):
        return sorted(STATUS_TRANSITIONS.get(obj.status, set()))


class CrmPropertyDetailSerializer(CrmPropertyListSerializer):
    # Pełna galeria tylko w szczegółach: na liście wystarczy zdjęcie główne
    # (każde zdjęcie to kilka podpisanych adresów, co mocno puchło przy wielu ofertach).
    gallery = PropertyGallerySerializer(many=True, read_only=True)
    description = serializers.CharField()
    documents = PropertyDocumentSerializer(many=True, read_only=True)
    owner = serializers.SerializerMethodField()
    agent = serializers.SerializerMethodField()
    heating = serializers.SerializerMethodField()
    media = serializers.SerializerMethodField()
    security = serializers.SerializerMethodField()
    features = serializers.SerializerMethodField()
    flat = serializers.SerializerMethodField()
    house = serializers.SerializerMethodField()
    plot = serializers.SerializerMethodField()
    show_owner_contact = serializers.BooleanField()
    key_number = serializers.CharField()
    views = serializers.SerializerMethodField()

    def get_views(self, obj):
        """Wyświetlenia strony oferty (tylko odwiedzający, którzy zgodzili się na analitykę)."""
        from datetime import timedelta

        from django.utils import timezone

        qs = obj.page_views.all()
        since = timezone.localdate() - timedelta(days=7)
        return {
            "total": qs.count(),
            "unique": qs.values("visitor").distinct().count(),
            "last7": qs.filter(day__gte=since).count(),
        }

    class Meta(CrmPropertyListSerializer.Meta):
        fields = CrmPropertyListSerializer.Meta.fields + (
            "gallery",
            "views",
            "description",
            "documents",
            "owner",
            "agent",
            "heating",
            "media",
            "security",
            "features",
            "flat",
            "house",
            "plot",
            "show_owner_contact",
            "key_number",
        )

    def get_owner(self, obj):
        o = obj.owner
        if not o:
            return None
        return {
            "id": o.id,
            "first_name": o.first_name,
            "last_name": o.last_name,
            "email": o.email,
            "phone": o.phone,
        }

    def get_agent(self, obj):
        a = obj.agent
        if not a:
            return None
        return {
            "id": a.id,
            "first_name": a.first_name,
            "last_name": a.last_name,
            "email": a.email,
            "photo_url": resolve_media_url(a.photo_url, private=False),
            "phone": getattr(a, "phone", None) or "",
            "role": getattr(a, "role", None),
        }

    def get_heating(self, obj):
        return _dict_items(obj.heating.all())

    def get_media(self, obj):
        return [
            {"id": link.media_type_id, "name": link.media_type.name}
            for link in obj.media_links.select_related("media_type").all()
        ]

    def get_security(self, obj):
        return _dict_items(obj.security.all())

    def get_features(self, obj):
        return _dict_items(obj.features.all())

    def get_flat(self, obj):
        flat = getattr(obj, "propertyflat", None)
        if not flat:
            return None
        return {
            "rooms": flat.rooms,
            "floor": flat.floor,
            "total_floors": flat.total_floors,
            "market_type": flat.market_type,
            "finish": flat.finish_condition,
            "build_year": flat.build_year,
            "ownership": flat.ownership_form,
            "rent_admin": float(flat.rent_admin) if flat.rent_admin is not None else None,
            "deposit": float(flat.deposit) if flat.deposit is not None else None,
            "balcony": None,
            "elevator": None,
            "basement": None,
            "parking": None,
        }

    def get_house(self, obj):
        house = getattr(obj, "propertyhouse", None)
        if not house:
            return None
        return {
            "plot_area": float(house.plot_area) if house.plot_area is not None else None,
            "roof": house.roof_type,
            "building_type": house.building_type,
            "recreational": house.is_recreational,
            "floors": house.total_floors,
            "build_year": house.build_year,
            "finish": house.finish_condition,
            "garage": None,
            "basement": None,
        }

    def get_plot(self, obj):
        plot = getattr(obj, "propertyplot", None)
        if not plot:
            return None
        return {
            "plot_type": plot.plot_type,
            "shape": plot.shape,
            "mpzp": "tak" if plot.has_mpzp else None,
            "wz": "tak" if plot.has_wz else None,
            "road_access": plot.road_type,
            "width": float(plot.width) if plot.width is not None else None,
            "length": float(plot.length) if plot.length is not None else None,
            "utilities": None,
        }


class CrmPropertyWriteSerializer(serializers.Serializer):
    property_type = serializers.ChoiceField(choices=["flat", "house", "plot"])
    transaction_type = serializers.ChoiceField(choices=["sale", "rent", "lease"])
    status = serializers.ChoiceField(
        choices=["draft", "active", "reserved", "sold", "rented", "archived"],
        default="draft",
        required=False,
    )
    title = serializers.CharField(max_length=255)
    # Szkic może powstać bez opisu, powierzchni i ceny; pełne dane są wymagane
    # od aktywacji (patrz validate() i `missing_for_activation`).
    description = serializers.CharField(required=False, allow_blank=True, default="")
    area = serializers.FloatField(min_value=0, required=False, default=0)
    price = serializers.FloatField(min_value=0, required=False, default=0)
    currency = serializers.ChoiceField(
        choices=["PLN", "EUR", "USD", "GBP", "CHF"],
        default="PLN",
        required=False,
    )
    owner = serializers.IntegerField(required=False, allow_null=True)
    agent = serializers.IntegerField(required=False, allow_null=True)
    show_owner_contact = serializers.BooleanField(required=False, default=False)
    key_number = serializers.CharField(required=False, allow_blank=True, default="")
    heating = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    media = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    security = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    features = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    location = serializers.DictField(required=False, allow_null=True)
    flat = serializers.DictField(required=False, allow_null=True)
    house = serializers.DictField(required=False, allow_null=True)
    plot = serializers.DictField(required=False, allow_null=True)

    def validate_description(self, value):
        from apps.tenant.properties.html_sanitizer import sanitize_description

        return sanitize_description(value)

    def validate(self, attrs):
        # Poza szkicem oferta musi mieć komplet podstawowych danych.
        if (attrs.get("status") or "draft") != "draft":
            missing = {}
            if not _plain_text(attrs.get("description")):
                missing["description"] = "Podaj opis oferty."
            if not attrs.get("area"):
                missing["area"] = "Podaj powierzchnię."
            if not attrs.get("price"):
                missing["price"] = "Podaj cenę."
            if missing:
                raise serializers.ValidationError(missing)
        return attrs


def _plain_text(html) -> str:
    """Tekst opisu bez znaczników (edytor zapisuje HTML, np. pusty akapit)."""
    return re.sub(r"<[^>]*>", " ", html or "").replace("&nbsp;", " ").strip()
