"""Serializery operations: wycena, eksporty, powiadomienia, audyt."""

from __future__ import annotations

from rest_framework import serializers

from apps.tenant.operations.models import (
    AuditLog,
    Notification,
    PropertyExport,
    ValuationRecord,
)

JOB_STATUSES = {"pending", "running", "succeeded", "failed"}
EXPORT_STATUSES = {"pending", "syncing", "synced", "error", "disabled"}
DEFAULT_PORTALS = ("Otodom", "OLX", "Gratka")


class ValuationSerializer(serializers.ModelSerializer):
    """Mapuje nazwy FE (avg/min/max) na kolumny modelu."""

    avg_price_per_m2 = serializers.DecimalField(
        source="average_market_price_m2",
        max_digits=10,
        decimal_places=2,
        read_only=True,
        allow_null=True,
    )
    min_price_per_m2 = serializers.DecimalField(
        source="lowest_market_price",
        max_digits=10,
        decimal_places=2,
        read_only=True,
        allow_null=True,
    )
    max_price_per_m2 = serializers.DecimalField(
        source="highest_market_price",
        max_digits=10,
        decimal_places=2,
        read_only=True,
        allow_null=True,
    )
    median_price_per_m2 = serializers.DecimalField(
        source="median_price_m2",
        max_digits=10,
        decimal_places=2,
        read_only=True,
        allow_null=True,
    )
    computed_at = serializers.DateTimeField(
        source="calculation_date", read_only=True
    )
    offer_price_per_m2 = serializers.SerializerMethodField()

    class Meta:
        model = ValuationRecord
        fields = (
            "id",
            "property",
            "avg_price_per_m2",
            "min_price_per_m2",
            "max_price_per_m2",
            "median_price_per_m2",
            "sample_size",
            "radius_m",
            "currency",
            "source",
            "computed_at",
            "job_status",
            "pdf_url",
            "error_message",
            "comparables",
            "outliers_removed",
            "offer_price_per_m2",
        )
        read_only_fields = fields

    def get_offer_price_per_m2(self, obj):
        """Cena ofertowa za m² — do porównania ze średnią rynkową w panelu."""
        prop = obj.property
        price = prop.price_pln_calculated or prop.price
        if not price or not prop.area:
            return None
        return round(float(price) / float(prop.area), 2)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Raport pobiera się przez zabezpieczony endpoint (wymaga logowania),
        # a nie przez publiczny adres pliku w MEDIA.
        data["pdf_url"] = (
            f"/api/crm/download/valuations/{instance.pk}/pdf" if instance.pdf_url else ""
        )
        return data


class PropertyExportSerializer(serializers.ModelSerializer):
    portal = serializers.CharField(source="portal_name")
    last_synced_at = serializers.DateTimeField(source="last_sync", allow_null=True)

    class Meta:
        model = PropertyExport
        fields = (
            "id",
            "property",
            "portal",
            "status",
            "external_id",
            "last_synced_at",
            "error_message",
        )
        read_only_fields = (
            "id",
            "property",
            "external_id",
            "last_synced_at",
            "error_message",
        )

    def validate_status(self, value):
        value = (value or "").strip()
        if value not in EXPORT_STATUSES:
            raise serializers.ValidationError("Nieprawidłowy status eksportu.")
        return value


class NotificationSerializer(serializers.ModelSerializer):
    """Aliasy FE: body ← message."""

    body = serializers.CharField(source="message", read_only=True)

    class Meta:
        model = Notification
        fields = (
            "id",
            "user",
            "type",
            "title",
            "body",
            "message",
            "link_url",
            "is_read",
            "read_at",
            "scheduled_at",
            "created_at",
        )
        read_only_fields = fields


class AuditLogSerializer(serializers.ModelSerializer):
    """Aliasy FE: actor/action/model_name/object_id/old_data/new_data/created_at."""

    actor = serializers.IntegerField(source="user_id", read_only=True, allow_null=True)
    actor_label = serializers.SerializerMethodField()
    action = serializers.CharField(source="event_type", read_only=True)
    model_name = serializers.CharField(source="entity_type", read_only=True)
    object_id = serializers.SerializerMethodField()
    old_data = serializers.JSONField(source="old_value", read_only=True, allow_null=True)
    new_data = serializers.JSONField(source="new_value", read_only=True, allow_null=True)
    created_at = serializers.DateTimeField(source="timestamp", read_only=True)
    ip_address = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = (
            "id",
            "actor",
            "actor_label",
            "action",
            "model_name",
            "object_id",
            "old_data",
            "new_data",
            "created_at",
            "ip_address",
        )
        read_only_fields = fields

    def get_actor_label(self, obj) -> str:
        u = obj.user
        if not u:
            return "system"
        name = f"{u.first_name} {u.last_name}".strip()
        return name or u.email or u.username or f"#{u.pk}"

    def get_object_id(self, obj) -> str:
        return str(obj.entity_id)

    def get_ip_address(self, _obj) -> None:
        return None
