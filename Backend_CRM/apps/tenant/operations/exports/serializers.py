"""Serializer eksportu oferty do portali."""

from __future__ import annotations

from rest_framework import serializers

from apps.tenant.operations.models import PropertyExport



EXPORT_STATUSES = {"pending", "syncing", "synced", "error", "disabled"}


DEFAULT_PORTALS = ("Otodom", "OLX", "Gratka")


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
