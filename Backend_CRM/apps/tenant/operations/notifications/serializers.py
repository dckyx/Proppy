"""Serializery powiadomień i dziennika audytu."""

from __future__ import annotations

from rest_framework import serializers

from apps.tenant.operations.models import AuditLog, Notification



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
