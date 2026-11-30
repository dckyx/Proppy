"""Widoki powiadomień i dziennika audytu w panelu CRM."""

from __future__ import annotations

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.operations.notifications.serializers import (
    AuditLogSerializer,
    NotificationSerializer,
)
from apps.tenant.operations.models import AuditLog, Notification
from apps.tenant.operations.notifications.notify import mark_notification_read
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin



def _require_admin(request):
    if not user_is_admin(request.user):
        return Response(
            {"detail": "Tylko administrator biura."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


class NotificationListView(CrmAuthMixin, APIView):
    """Zwraca listę powiadomień zalogowanego użytkownika."""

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
    """Dziennik audytu, dostępny tylko dla admina."""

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
