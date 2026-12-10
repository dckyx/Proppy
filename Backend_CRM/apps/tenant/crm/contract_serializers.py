"""Serializery umów biura."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.tenant.crm.models import AgencyContract, Client
from apps.tenant.properties.models import Property

User = get_user_model()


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
    file_uploaded_by_name = serializers.SerializerMethodField()
    file_modified_by_name = serializers.SerializerMethodField()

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
            "file_size",
            "file_uploaded_at",
            "file_uploaded_by",
            "file_uploaded_by_name",
            "file_modified_at",
            "file_modified_by",
            "file_modified_by_name",
            "agent_name",
            "client_name",
            "property_title",
            "allowed_transitions",
        )
        read_only_fields = (
            "id",
            "file_name",
            "file_size",
            "file_uploaded_at",
            "file_uploaded_by",
            "file_uploaded_by_name",
            "file_modified_at",
            "file_modified_by",
            "file_modified_by_name",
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
        """Plik jest prywatny, więc API podaje tylko ścieżkę pobrania (nigdy adresu S3)."""
        if obj.file_name:
            return f"/api/crm/download/contracts/{obj.pk}/file"
        return ""

    @staticmethod
    def _user_label(user):
        if user is None:
            return None
        name = f"{user.first_name} {user.last_name}".strip()
        return name or user.email

    def get_file_uploaded_by_name(self, obj):
        return self._user_label(obj.file_uploaded_by)

    def get_file_modified_by_name(self, obj):
        return self._user_label(obj.file_modified_by)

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
        """Umowa sprzedającego dotyczy jednej konkretnej nieruchomości tego klienta."""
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
        # status zmienia się tylko przez endpoint /status/
        validated_data.pop("status", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        return instance
