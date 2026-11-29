"""Serializery lejka sprzedaży: leady, zadania, spotkania i oględziny."""

from __future__ import annotations

from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import serializers

from apps.tenant.crm.models import Appointment, Client, Lead, PropertyViewing, Task
from apps.tenant.crm.viewing_sync import (
    VIEWING_MEETING_TYPE,
    appointment_from_viewing,
    linked_viewing_id,
    viewing_from_appointment,
)
from apps.tenant.properties.models import Property

User = get_user_model()


LEAD_STATUSES = {"new", "contacted", "qualified", "converted", "lost"}


APPOINTMENT_STATUSES = {"scheduled", "completed", "cancelled", "no_show"}


MEETING_TYPES = {"viewing", "meeting", "call", "other", "acquisition"}


VIEWING_STATUSES = {"scheduled", "completed", "cancelled", "offer"}


class LeadSerializer(serializers.ModelSerializer):
    property_title = serializers.SerializerMethodField()
    # Opiekun leada = opiekun oferty, na którą lead przyszedł (zmienia się razem z ofertą).
    agent = serializers.SerializerMethodField()
    agent_name = serializers.SerializerMethodField()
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
            "agent",
            "agent_name",
        )
        read_only_fields = ("id", "property_title", "client", "agent", "agent_name")
        # Bez statusu lead startuje jako „new” (patrz create()).
        extra_kwargs = {"status": {"required": False}}

    def get_property_title(self, obj):
        return obj.property.title if obj.property_id else None

    def get_agent(self, obj):
        return obj.property.agent_id if obj.property_id else None

    def get_agent_name(self, obj):
        agent = obj.property.agent if obj.property_id else None
        if not agent:
            return None
        return f"{agent.first_name} {agent.last_name}".strip() or agent.email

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
