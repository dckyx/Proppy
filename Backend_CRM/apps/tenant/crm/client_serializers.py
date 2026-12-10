"""Serializery klientów, ich wymagań i dopasowań ofert."""

from __future__ import annotations

import re

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django.core.exceptions import ObjectDoesNotExist
from rest_framework import serializers

from apps.tenant.crm.client_status import has_contract_in_force
from apps.tenant.crm.models import Client, ClientPropertyMatch, ClientRequirement

User = get_user_model()


CLIENT_STATUSES = {"lead", "active", "inactive", "archived"}


FEEDBACK_CHOICES = {"interested", "not_interested", "maybe", "no_response", ""}


PROPERTY_TYPES = {"flat", "house", "plot", ""}


MAX_REQUIREMENT_LOCATIONS = 20


# kod pocztowy: 00-000 albo samo 00000 (normalizowane do postaci z myślnikiem)
POSTAL_CODE_RE = re.compile(r"^(\d{2})-?(\d{3})$")


def _point_to_geojson(point):
    if not point:
        return None
    return {"type": "Point", "coordinates": [point.x, point.y]}


def _geojson_to_point(value):
    if value is None or value == "":
        return None
    if isinstance(value, Point):
        return value
    if isinstance(value, dict) and value.get("type") == "Point":
        coords = value.get("coordinates") or []
        if len(coords) >= 2:
            lng, lat = float(coords[0]), float(coords[1])
            return Point(lng, lat, srid=4326)
    raise serializers.ValidationError("Oczekiwano GeoJSON Point {type, coordinates}.")


class AgentOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "first_name", "last_name", "email", "role", "is_owner")


class ClientRequirementSerializer(serializers.ModelSerializer):
    """Zamienia nazwy pól z frontendu (np. price_min) na kolumny modelu (np. min_price)."""

    price_min = serializers.DecimalField(
        source="min_price",
        max_digits=15,
        decimal_places=2,
        required=False,
        allow_null=True,
    )
    price_max = serializers.DecimalField(
        source="max_price",
        max_digits=15,
        decimal_places=2,
        required=False,
        allow_null=True,
    )
    area_min = serializers.DecimalField(
        source="min_area",
        max_digits=10,
        decimal_places=2,
        required=False,
        allow_null=True,
    )
    area_max = serializers.DecimalField(
        source="max_area",
        max_digits=10,
        decimal_places=2,
        required=False,
        allow_null=True,
    )
    search_point = serializers.JSONField(required=False, allow_null=True)
    property_type = serializers.CharField(
        required=False, allow_blank=True, allow_null=True
    )
    radius_km = serializers.IntegerField(required=False, allow_null=True)
    locations = serializers.JSONField(required=False)
    areas = serializers.JSONField(required=False)

    class Meta:
        model = ClientRequirement
        fields = (
            "id",
            "client",
            "property_type",
            "price_min",
            "price_max",
            "area_min",
            "area_max",
            "search_point",
            "radius_km",
            "locations",
            "areas",
        )
        read_only_fields = ("id", "client")

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["search_point"] = _point_to_geojson(instance.search_point)
        # starsze wymagania (z jednym punktem) pokazujemy jako jeden obszar
        if not data.get("areas") and instance.search_point and instance.radius_km:
            data["areas"] = [
                {
                    "lat": instance.search_point.y,
                    "lng": instance.search_point.x,
                    "radius_km": int(instance.radius_km),
                    "label": "",
                }
            ]
        # puste teksty zamieniamy na null, bo tego oczekuje frontend
        if data.get("property_type") == "":
            data["property_type"] = None
        return data

    def validate_property_type(self, value):
        if value is None:
            return ""
        value = str(value).strip()
        if value not in PROPERTY_TYPES:
            raise serializers.ValidationError("Nieprawidłowy typ nieruchomości.")
        return value

    def validate_search_point(self, value):
        return _geojson_to_point(value)

    def validate_radius_km(self, value):
        if value is None:
            return None
        if value < 1 or value > 100:
            raise serializers.ValidationError("Promień musi być w zakresie 1–100 km.")
        return value

    def validate_areas(self, value):
        """Sprawdza listę obszarów {lat, lng, radius_km, label}: maksymalnie 10 obszarów i promień od 1 do 100 km."""
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Obszary muszą być listą.")
        if len(value) > 10:
            raise serializers.ValidationError("Można ustawić najwyżej 10 obszarów.")
        cleaned = []
        for item in value:
            try:
                lat, lng = float(item["lat"]), float(item["lng"])
                radius = int(round(float(item["radius_km"])))
            except (KeyError, TypeError, ValueError):
                raise serializers.ValidationError(
                    "Każdy obszar to obiekt {lat, lng, radius_km}."
                ) from None
            if not (-90 <= lat <= 90 and -180 <= lng <= 180):
                raise serializers.ValidationError("Nieprawidłowe współrzędne obszaru.")
            if not 1 <= radius <= 100:
                raise serializers.ValidationError("Promień musi być w zakresie 1–100 km.")
            cleaned.append(
                {
                    "lat": round(lat, 6),
                    "lng": round(lng, 6),
                    "radius_km": radius,
                    "label": str(item.get("label") or "").strip()[:120],
                }
            )
        return cleaned

    def validate(self, attrs):
        # search_point i radius_km powtarzają pierwszy obszar (to pola starego formatu)
        if "areas" in attrs:
            first = attrs["areas"][0] if attrs["areas"] else None
            attrs["search_point"] = (
                Point(first["lng"], first["lat"], srid=4326) if first else None
            )
            attrs["radius_km"] = first["radius_km"] if first else None
        return attrs

    def validate_locations(self, value):
        """Sprawdza listę lokalizacji {city, district}: obcina spacje, usuwa puste i powtórzone wpisy."""
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Lokalizacje muszą być listą.")

        cleaned: list[dict] = []
        seen: set[tuple[str, str]] = set()
        for item in value:
            if not isinstance(item, dict):
                raise serializers.ValidationError(
                    "Każda lokalizacja to obiekt {city, district}."
                )
            city = str(item.get("city") or "").strip()
            district = str(item.get("district") or "").strip()
            if not city:
                raise serializers.ValidationError("Podaj miasto dla każdej lokalizacji.")
            if len(city) > 100 or len(district) > 100:
                raise serializers.ValidationError("Nazwa lokalizacji jest za długa.")
            key = (city.casefold(), district.casefold())
            if key in seen:
                continue
            seen.add(key)
            cleaned.append({"city": city, "district": district})

        if len(cleaned) > MAX_REQUIREMENT_LOCATIONS:
            raise serializers.ValidationError(
                f"Maksymalnie {MAX_REQUIREMENT_LOCATIONS} lokalizacji."
            )
        return cleaned


class ClientListSerializer(serializers.ModelSerializer):
    assigned_agent = serializers.IntegerField(
        source="agent_id", required=False, allow_null=True
    )
    assigned_agent_name = serializers.SerializerMethodField()
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(required=False, allow_blank=True)
    address_city = serializers.CharField(
        required=False, allow_blank=True, max_length=100
    )
    address_postal_code = serializers.CharField(
        required=False, allow_blank=True, max_length=10
    )
    address_street = serializers.CharField(
        required=False, allow_blank=True, max_length=150
    )
    address_house_number = serializers.CharField(
        required=False, allow_blank=True, max_length=20
    )
    notes = serializers.CharField(required=False, allow_blank=True)
    has_requirements = serializers.SerializerMethodField()
    matches_count = serializers.SerializerMethodField()

    class Meta:
        model = Client
        fields = (
            "id",
            "first_name",
            "last_name",
            "email",
            "phone",
            "address_city",
            "address_postal_code",
            "address_street",
            "address_house_number",
            "is_buyer",
            "is_seller",
            "status",
            "assigned_agent",
            "assigned_agent_name",
            "notes",
            "deleted_at",
            "has_requirements",
            "matches_count",
        )
        read_only_fields = ("id", "deleted_at", "assigned_agent_name", "has_requirements", "matches_count")

    def get_assigned_agent_name(self, obj):
        if not obj.agent_id:
            return None
        agent = obj.agent
        name = f"{agent.first_name} {agent.last_name}".strip()
        return name or agent.email or agent.username

    def get_has_requirements(self, obj):
        try:
            return obj.requirements is not None
        except ObjectDoesNotExist:
            return False

    def get_matches_count(self, obj):
        if hasattr(obj, "_matches_count"):
            return obj._matches_count
        return obj.matches.count()

    def validate_address_postal_code(self, value):
        value = (value or "").strip()
        if not value:
            return ""
        match = POSTAL_CODE_RE.match(value)
        if not match:
            raise serializers.ValidationError(
                "Podaj kod pocztowy w formacie 00-000."
            )
        return f"{match.group(1)}-{match.group(2)}"

    def validate_status(self, value):
        if value not in CLIENT_STATUSES:
            raise serializers.ValidationError("Nieprawidłowy status klienta.")
        if value == "lead" and self.instance is not None and has_contract_in_force(self.instance):
            raise serializers.ValidationError(
                "Klient ma obowiązującą umowę, więc nie może mieć statusu „Lead”."
            )
        return value

    def validate(self, attrs):
        is_buyer = attrs.get("is_buyer", getattr(self.instance, "is_buyer", False))
        is_seller = attrs.get("is_seller", getattr(self.instance, "is_seller", False))
        if not is_buyer and not is_seller:
            raise serializers.ValidationError(
                {"is_buyer": "Zaznacz rolę: kupujący i/lub sprzedający."}
            )
        return attrs


class ClientDetailSerializer(ClientListSerializer):
    requirements = serializers.SerializerMethodField()

    class Meta(ClientListSerializer.Meta):
        fields = ClientListSerializer.Meta.fields + ("requirements",)

    def get_requirements(self, obj):
        try:
            return ClientRequirementSerializer(obj.requirements).data
        except ObjectDoesNotExist:
            return None


class ClientWriteSerializer(ClientListSerializer):
    """Serializer do tworzenia i edycji klienta."""

    assigned_agent = serializers.PrimaryKeyRelatedField(
        source="agent",
        queryset=User.objects.filter(deleted_at__isnull=True, is_active=True),
        required=False,
        allow_null=True,
    )

    def create(self, validated_data):
        return Client.objects.create(**validated_data)

    def update(self, instance, validated_data):
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        return instance


class MatchSerializer(serializers.ModelSerializer):
    score = serializers.IntegerField(source="match_score", read_only=True)
    notified = serializers.BooleanField(source="is_notified")
    feedback = serializers.CharField(
        source="client_feedback", required=False, allow_blank=True
    )
    client_name = serializers.SerializerMethodField()
    property_title = serializers.SerializerMethodField()
    property_price = serializers.SerializerMethodField()
    property_city = serializers.SerializerMethodField()
    property_type = serializers.SerializerMethodField()
    property_area = serializers.SerializerMethodField()
    property_image_url = serializers.SerializerMethodField()
    property_transaction_type = serializers.SerializerMethodField()
    property_rooms = serializers.SerializerMethodField()
    req_price_min = serializers.SerializerMethodField()
    req_price_max = serializers.SerializerMethodField()
    req_area_min = serializers.SerializerMethodField()
    req_area_max = serializers.SerializerMethodField()
    req_property_type = serializers.SerializerMethodField()
    req_radius_km = serializers.SerializerMethodField()

    class Meta:
        model = ClientPropertyMatch
        fields = (
            "id",
            "client",
            "property",
            "score",
            "notified",
            "emailed_at",
            "pdf_at",
            "feedback",
            "client_name",
            "property_title",
            "property_price",
            "property_city",
            "property_type",
            "property_area",
            "property_image_url",
            "property_transaction_type",
            "property_rooms",
            "req_price_min",
            "req_price_max",
            "req_area_min",
            "req_area_max",
            "req_property_type",
            "req_radius_km",
        )
        read_only_fields = (
            "id",
            "client",
            "property",
            "score",
            "emailed_at",
            "pdf_at",
            "client_name",
            "property_title",
            "property_price",
            "property_city",
            "property_type",
            "property_area",
            "property_image_url",
            "property_transaction_type",
            "property_rooms",
            "req_price_min",
            "req_price_max",
            "req_area_min",
            "req_area_max",
            "req_property_type",
            "req_radius_km",
        )

    def _req(self, obj):
        try:
            return obj.client.requirements
        except ClientRequirement.DoesNotExist:
            return None
        except AttributeError:
            return None

    def get_client_name(self, obj):
        return f"{obj.client.first_name} {obj.client.last_name}".strip()

    def get_property_title(self, obj):
        return obj.property.title

    def get_property_price(self, obj):
        val = obj.property.price_pln_calculated or obj.property.price
        return float(val) if val is not None else None

    def get_property_city(self, obj):
        loc = getattr(obj.property, "location", None)
        return loc.city if loc else None

    def get_property_type(self, obj):
        return obj.property.property_type

    def get_property_area(self, obj):
        val = obj.property.area
        return float(val) if val is not None else None

    def get_property_image_url(self, obj):
        from apps.tenant.properties.public_serializers import main_gallery_item
        from apps.tenant.properties.storage import image_urls

        item = main_gallery_item(obj.property)
        return image_urls(item.image_url, item.variants)["medium_url"] if item else None

    def get_property_transaction_type(self, obj):
        return getattr(obj.property, "transaction_type", None)

    def get_property_rooms(self, obj):
        flat = getattr(obj.property, "propertyflat", None)
        if flat is not None and getattr(flat, "rooms", None) is not None:
            return flat.rooms
        return None

    def get_req_price_min(self, obj):
        req = self._req(obj)
        if not req or req.min_price is None:
            return None
        return float(req.min_price)

    def get_req_price_max(self, obj):
        req = self._req(obj)
        if not req or req.max_price is None:
            return None
        return float(req.max_price)

    def get_req_area_min(self, obj):
        req = self._req(obj)
        if not req or req.min_area is None:
            return None
        return float(req.min_area)

    def get_req_area_max(self, obj):
        req = self._req(obj)
        if not req or req.max_area is None:
            return None
        return float(req.max_area)

    def get_req_property_type(self, obj):
        req = self._req(obj)
        if not req:
            return None
        return req.property_type or None

    def get_req_radius_km(self, obj):
        req = self._req(obj)
        if not req or req.radius_km is None:
            return None
        return int(req.radius_km)

    def validate_feedback(self, value):
        value = (value or "").strip()
        if value not in FEEDBACK_CHOICES:
            raise serializers.ValidationError("Nieprawidłowa wartość feedbacku.")
        return value
