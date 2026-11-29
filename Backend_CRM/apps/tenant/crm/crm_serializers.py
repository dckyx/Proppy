"""Serializery CRM: klienci, wymagania, dopasowania (API pod frontend)."""

from __future__ import annotations

from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from rest_framework import serializers

from apps.tenant.crm.models import (
    AgencyContract,
    Appointment,
    Client,
    ClientPropertyMatch,
    ClientRequirement,
    Lead,
    PropertyViewing,
    Task,
)
from apps.tenant.crm.viewing_sync import (
    VIEWING_MEETING_TYPE,
    appointment_from_viewing,
    linked_viewing_id,
    viewing_from_appointment,
)
from apps.tenant.properties.models import Property

User = get_user_model()

CLIENT_STATUSES = {"lead", "active", "inactive", "archived"}
FEEDBACK_CHOICES = {"interested", "not_interested", "maybe", "no_response", ""}
PROPERTY_TYPES = {"flat", "house", "plot", ""}
MAX_REQUIREMENT_LOCATIONS = 20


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
    """Mapuje nazwy pól FE (price_min…) na kolumny modelu (min_price…)."""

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
        )
        read_only_fields = ("id", "client")

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["search_point"] = _point_to_geojson(instance.search_point)
        # Puste stringi → null dla FE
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

    def validate_locations(self, value):
        """Lista {city, district?}: przycina spacje, usuwa puste i duplikaty."""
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

    def validate_status(self, value):
        if value not in CLIENT_STATUSES:
            raise serializers.ValidationError("Nieprawidłowy status klienta.")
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
    """Tworzenie / edycja — przypisanie agenta po ID."""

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
        from apps.tenant.properties.serializers import main_gallery_item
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


# --- Pipeline: leady, zadania, spotkania, oględziny ---

LEAD_STATUSES = {"new", "contacted", "qualified", "converted", "lost"}
APPOINTMENT_STATUSES = {"scheduled", "completed", "cancelled", "no_show"}
MEETING_TYPES = {"viewing", "meeting", "call", "other", "acquisition"}
VIEWING_STATUSES = {"scheduled", "completed", "cancelled", "offer"}


class LeadSerializer(serializers.ModelSerializer):
    property_title = serializers.SerializerMethodField()
    property = serializers.PrimaryKeyRelatedField(
        queryset=Property.objects.all(),
    )

    class Meta:
        model = Lead
        fields = (
            "id",
            "property",
            "property_title",
            "name",
            "email",
            "phone",
            "message",
            "status",
            "source",
            "client",
        )
        read_only_fields = ("id", "property_title", "client")
        # Bez statusu lead startuje jako „new” (patrz create()).
        extra_kwargs = {"status": {"required": False}}

    def get_property_title(self, obj):
        return obj.property.title if obj.property_id else None

    def validate_status(self, value):
        value = (value or "").strip()
        if value not in LEAD_STATUSES:
            raise serializers.ValidationError("Nieprawidłowy status leada.")
        return value

    def validate(self, attrs):
        email = attrs.get("email", getattr(self.instance, "email", ""))
        phone = attrs.get("phone", getattr(self.instance, "phone", ""))
        if self.instance is None:
            email = attrs.get("email", "")
            phone = attrs.get("phone", "")
        if not (email or "").strip() and not (phone or "").strip():
            raise serializers.ValidationError(
                {"email": "Podaj e-mail lub telefon."}
            )
        return attrs

    def create(self, validated_data):
        validated_data.setdefault("status", "new")
        return Lead.objects.create(**validated_data)

    def update(self, instance, validated_data):
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        return instance


class TaskSerializer(serializers.ModelSerializer):
    agent = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(deleted_at__isnull=True, is_active=True),
        required=False,
    )
    client = serializers.PrimaryKeyRelatedField(
        queryset=Client.objects.filter(deleted_at__isnull=True),
        required=False,
        allow_null=True,
    )
    property = serializers.PrimaryKeyRelatedField(
        queryset=Property.objects.all(),
        required=False,
        allow_null=True,
    )
    agent_name = serializers.SerializerMethodField()
    client_name = serializers.SerializerMethodField()
    property_title = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = (
            "id",
            "title",
            "description",
            "due_date",
            "is_completed",
            "agent",
            "client",
            "property",
            "agent_name",
            "client_name",
            "property_title",
        )
        read_only_fields = ("id", "agent_name", "client_name", "property_title")

    def get_agent_name(self, obj):
        if not obj.agent_id:
            return None
        name = f"{obj.agent.first_name} {obj.agent.last_name}".strip()
        return name or obj.agent.email

    def get_client_name(self, obj):
        if not obj.client_id:
            return None
        return f"{obj.client.first_name} {obj.client.last_name}".strip()

    def get_property_title(self, obj):
        return obj.property.title if obj.property_id else None

    def create(self, validated_data):
        return Task.objects.create(**validated_data)

    def update(self, instance, validated_data):
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        return instance


class AppointmentSerializer(serializers.ModelSerializer):
    agent = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(deleted_at__isnull=True, is_active=True),
        required=False,
    )
    client = serializers.PrimaryKeyRelatedField(
        queryset=Client.objects.filter(deleted_at__isnull=True),
        required=False,
        allow_null=True,
    )
    property = serializers.PrimaryKeyRelatedField(
        queryset=Property.objects.all(),
        required=False,
        allow_null=True,
    )
    attendees = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(deleted_at__isnull=True, is_active=True),
        many=True,
        required=False,
    )
    attendee_names = serializers.SerializerMethodField()
    agent_name = serializers.SerializerMethodField()
    client_name = serializers.SerializerMethodField()
    property_title = serializers.SerializerMethodField()
    viewing = serializers.SerializerMethodField()

    class Meta:
        model = Appointment
        fields = (
            "id",
            "agent",
            "client",
            "property",
            "start_time",
            "end_time",
            "meeting_type",
            "status",
            "external_offer_url",
            "address",
            "contact_name",
            "contact_phone",
            "contact_email",
            "client_notified_at",
            "description",
            "attendees",
            "attendee_names",
            "agent_name",
            "client_name",
            "property_title",
            "viewing",
        )
        read_only_fields = (
            "id",
            "client_notified_at",
            "attendee_names",
            "agent_name",
            "client_name",
            "property_title",
            "viewing",
        )

    def get_agent_name(self, obj):
        name = f"{obj.agent.first_name} {obj.agent.last_name}".strip()
        return name or obj.agent.email

    def get_attendee_names(self, obj):
        return [
            (f"{u.first_name} {u.last_name}".strip() or u.email)
            for u in obj.attendees.all()
        ]

    def get_client_name(self, obj):
        """Z kim jest spotkanie: klient, osoba spoza bazy albo zaproszeni agenci."""
        if obj.client_id:
            return f"{obj.client.first_name} {obj.client.last_name}".strip()
        return obj.contact_name or ", ".join(self.get_attendee_names(obj))

    def get_property_title(self, obj):
        return obj.property.title if obj.property_id else None

    def validate_status(self, value):
        value = (value or "").strip()
        if value not in APPOINTMENT_STATUSES:
            raise serializers.ValidationError("Nieprawidłowy status spotkania.")
        return value

    def validate_meeting_type(self, value):
        value = (value or "").strip()
        if value not in MEETING_TYPES:
            raise serializers.ValidationError("Nieprawidłowy typ spotkania.")
        return value

    def get_viewing(self, obj):
        return linked_viewing_id(obj)

    def validate(self, attrs):
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start and end and end <= start:
            raise serializers.ValidationError(
                {"end_time": "Koniec musi być po początku."}
            )
        meeting_type = attrs.get(
            "meeting_type", getattr(self.instance, "meeting_type", "meeting")
        )
        prop = attrs.get("property", getattr(self.instance, "property", None))
        client = attrs.get("client", getattr(self.instance, "client", None))
        contact = (
            attrs.get("contact_name", getattr(self.instance, "contact_name", "")) or ""
        ).strip()
        description = (
            attrs.get("description", getattr(self.instance, "description", "")) or ""
        ).strip()
        if "attendees" in attrs:
            attendees = list(attrs["attendees"])
        elif self.instance is not None:
            attendees = list(self.instance.attendees.all())
        else:
            attendees = []
        # Wymagane dane zależą od rodzaju spotkania
        if meeting_type == VIEWING_MEETING_TYPE:
            if client is None:
                raise serializers.ValidationError(
                    {"client": "Oględziny wymagają klienta."}
                )
        elif meeting_type in {"acquisition", "call"}:
            if client is None and not contact:
                raise serializers.ValidationError(
                    {"contact_name": "Podaj klienta albo dane kontaktowe osoby."}
                )
        elif meeting_type == "meeting":
            if client is None and not contact and not attendees:
                raise serializers.ValidationError(
                    {"client": "Dodaj klienta, osobę spoza bazy lub innego agenta."}
                )
        elif client is None and not contact and not attendees and not description:
            raise serializers.ValidationError(
                {"description": "Dodaj opis albo uczestnika wydarzenia."}
            )
        if meeting_type == VIEWING_MEETING_TYPE and prop is None:
            raise serializers.ValidationError(
                {"property": "Oględziny muszą dotyczyć konkretnej oferty."}
            )
        if (
            self.instance is not None
            and meeting_type != VIEWING_MEETING_TYPE
            and linked_viewing_id(self.instance)
        ):
            raise serializers.ValidationError(
                {
                    "meeting_type": "To spotkanie jest wpisem w dzienniku oględzin, "
                    "więc nie można zmienić jego typu."
                }
            )
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        validated_data.setdefault("status", "scheduled")
        validated_data.setdefault("meeting_type", "meeting")
        attendees = validated_data.pop("attendees", [])
        appt = Appointment.objects.create(**validated_data)
        if attendees:
            appt.attendees.set(attendees)
        viewing_from_appointment(appt)
        return appt

    @transaction.atomic
    def update(self, instance, validated_data):
        attendees = validated_data.pop("attendees", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        if attendees is not None:
            instance.attendees.set(attendees)
        viewing_from_appointment(instance)
        return instance


class PropertyViewingSerializer(serializers.ModelSerializer):
    agent = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(deleted_at__isnull=True, is_active=True),
        required=False,
    )
    client = serializers.PrimaryKeyRelatedField(
        queryset=Client.objects.filter(deleted_at__isnull=True),
    )
    property = serializers.PrimaryKeyRelatedField(
        queryset=Property.objects.all(),
    )
    agent_name = serializers.SerializerMethodField()
    client_name = serializers.SerializerMethodField()
    property_title = serializers.SerializerMethodField()
    end_time = serializers.SerializerMethodField()
    duration_minutes = serializers.IntegerField(
        write_only=True, required=False, min_value=15, max_value=480
    )

    class Meta:
        model = PropertyViewing
        fields = (
            "id",
            "property",
            "client",
            "agent",
            "viewing_date",
            "client_feedback",
            "status",
            "price_offered",
            "agent_name",
            "client_name",
            "property_title",
            "appointment",
            "end_time",
            "duration_minutes",
        )
        read_only_fields = (
            "id",
            "agent_name",
            "client_name",
            "property_title",
            "appointment",
            "end_time",
        )
        extra_kwargs = {"status": {"required": False}}

    def get_end_time(self, obj):
        appt = obj.appointment
        return serializers.DateTimeField().to_representation(appt.end_time) if appt else None

    def get_agent_name(self, obj):
        name = f"{obj.agent.first_name} {obj.agent.last_name}".strip()
        return name or obj.agent.email

    def get_client_name(self, obj):
        return f"{obj.client.first_name} {obj.client.last_name}".strip()

    def get_property_title(self, obj):
        return obj.property.title if obj.property_id else None

    def validate_status(self, value):
        value = (value or "").strip()
        if value not in VIEWING_STATUSES:
            raise serializers.ValidationError("Nieprawidłowy status oględzin.")
        return value

    @staticmethod
    def _pop_duration(validated_data):
        minutes = validated_data.pop("duration_minutes", None)
        return timedelta(minutes=minutes) if minutes else None

    @transaction.atomic
    def create(self, validated_data):
        duration = self._pop_duration(validated_data)
        validated_data.setdefault("status", "scheduled")
        validated_data.setdefault("client_feedback", "")
        viewing = PropertyViewing.objects.create(**validated_data)
        appointment_from_viewing(viewing, duration)
        return viewing

    @transaction.atomic
    def update(self, instance, validated_data):
        duration = self._pop_duration(validated_data)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        appointment_from_viewing(instance, duration)
        return instance


# --- Umowy pośrednictwa ---

CONTRACT_TYPES = {"exclusive", "open", "rent", "other"}
CLIENT_ROLES = {"buyer", "seller"}
COMMISSION_TYPES = {"percent", "fixed"}
CONTRACT_STATUSES = {"draft", "active", "completed", "cancelled"}
CONTRACT_STATUS_TRANSITIONS = {
    "draft": {"active", "cancelled"},
    "active": {"completed", "cancelled"},
    "completed": set(),
    "cancelled": set(),
}


class AgencyContractSerializer(serializers.ModelSerializer):
    agent = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(deleted_at__isnull=True, is_active=True),
        required=False,
    )
    client = serializers.PrimaryKeyRelatedField(
        queryset=Client.objects.filter(deleted_at__isnull=True),
    )
    property = serializers.PrimaryKeyRelatedField(
        queryset=Property.objects.all(),
        required=False,
        allow_null=True,
    )
    agent_name = serializers.SerializerMethodField()
    client_name = serializers.SerializerMethodField()
    property_title = serializers.SerializerMethodField()
    allowed_transitions = serializers.SerializerMethodField()
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = AgencyContract
        fields = (
            "id",
            "agent",
            "client",
            "property",
            "contract_type",
            "client_role",
            "commission_type",
            "commission_value",
            "start_date",
            "end_date",
            "status",
            "file_url",
            "file_name",
            "agent_name",
            "client_name",
            "property_title",
            "allowed_transitions",
        )
        read_only_fields = (
            "id",
            "file_name",
            "agent_name",
            "client_name",
            "property_title",
            "allowed_transitions",
        )
        extra_kwargs = {"status": {"required": False}}

    def get_agent_name(self, obj):
        name = f"{obj.agent.first_name} {obj.agent.last_name}".strip()
        return name or obj.agent.email

    def get_client_name(self, obj):
        return f"{obj.client.first_name} {obj.client.last_name}".strip()

    def get_property_title(self, obj):
        return obj.property.title if obj.property_id else None

    def get_allowed_transitions(self, obj):
        return sorted(CONTRACT_STATUS_TRANSITIONS.get(obj.status, set()))

    def get_file_url(self, obj):
        """Plik z uploadu pobiera się przez API (jest prywatny); stare linki — bez zmian."""
        if obj.file_name:
            return f"/api/crm/download/contracts/{obj.pk}/file"
        return obj.file_url or ""

    def validate_contract_type(self, value):
        value = (value or "").strip()
        if value not in CONTRACT_TYPES:
            raise serializers.ValidationError("Nieprawidłowy typ umowy.")
        return value

    def validate_client_role(self, value):
        value = (value or "").strip()
        if value not in CLIENT_ROLES:
            raise serializers.ValidationError("Nieprawidłowa rola klienta.")
        return value

    def validate_commission_type(self, value):
        value = (value or "").strip()
        if value not in COMMISSION_TYPES:
            raise serializers.ValidationError("Nieprawidłowy typ prowizji.")
        return value

    def validate_status(self, value):
        value = (value or "").strip()
        if value not in CONTRACT_STATUSES:
            raise serializers.ValidationError("Nieprawidłowy status umowy.")
        return value

    def validate(self, attrs):
        self._validate_property(attrs)
        commission_type = attrs.get(
            "commission_type", getattr(self.instance, "commission_type", None)
        )
        commission_value = attrs.get(
            "commission_value", getattr(self.instance, "commission_value", None)
        )
        if commission_type == "percent" and commission_value is not None:
            if commission_value < 0 or commission_value > 100:
                raise serializers.ValidationError(
                    {"commission_value": "Prowizja % musi być w zakresie 0–100."}
                )
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError(
                {"end_date": "Data zakończenia nie może być wcześniejsza niż start."}
            )
        return attrs

    def _validate_property(self, attrs):
        """
        Umowa sprzedającego dotyczy jednej, konkretnej nieruchomości tego klienta.
        Umowa kupującego jest ogólna — bez nieruchomości.
        """
        if not ({"client", "client_role", "property"} & attrs.keys()):
            return
        role = attrs.get("client_role", getattr(self.instance, "client_role", None))
        client = attrs.get("client", getattr(self.instance, "client", None))
        prop = attrs.get("property", getattr(self.instance, "property", None))

        if role == "buyer":
            attrs["property"] = None
            return
        if prop is None:
            raise serializers.ValidationError(
                {"property": "Umowa sprzedaży musi dotyczyć konkretnej nieruchomości."}
            )
        if client is not None and prop.owner_id != client.pk:
            raise serializers.ValidationError(
                {"property": "Ta nieruchomość nie należy do wybranego klienta."}
            )

    def create(self, validated_data):
        validated_data.setdefault("status", "draft")
        return AgencyContract.objects.create(**validated_data)

    def update(self, instance, validated_data):
        # Status tylko przez endpoint /status/ — ignoruj przy PATCH treści
        validated_data.pop("status", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        return instance
