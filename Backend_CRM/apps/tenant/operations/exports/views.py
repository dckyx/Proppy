"""Eksport ofert do portali: lista, synchronizacja i szczegóły."""

from __future__ import annotations

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.operations.exports.serializers import (
    DEFAULT_PORTALS,
    PropertyExportSerializer,
)
from apps.tenant.operations.models import PropertyExport
from apps.tenant.operations.tasks import run_portal_sync
from apps.tenant.operations.valuation.views import _enqueue, _get_property, _schema_name
from apps.tenant.users.permissions import CrmAuthMixin



class PropertyExportsView(CrmAuthMixin, APIView):
    """
    GET  — badge'e statusów portalowych.
    POST — upewnij się, że placeholdery Otodom/OLX/Gratka istnieją.
    """

    def get(self, request, pk):
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)
        rows = list(PropertyExport.objects.filter(property=prop).order_by("portal_name"))
        return Response(
            {
                "results": PropertyExportSerializer(rows, many=True).data,
                "count": len(rows),
            }
        )

    def post(self, request, pk):
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)

        portals = request.data.get("portals") or list(DEFAULT_PORTALS)
        created = []
        for name in portals:
            name = str(name).strip()
            if not name:
                continue
            row, was_created = PropertyExport.objects.get_or_create(
                property=prop,
                portal_name=name,
                defaults={"status": "pending"},
            )
            if was_created:
                created.append(row.id)

        rows = list(PropertyExport.objects.filter(property=prop).order_by("portal_name"))
        return Response(
            {
                "results": PropertyExportSerializer(rows, many=True).data,
                "count": len(rows),
                "created_ids": created,
            },
            status=status.HTTP_200_OK,
        )


class PropertyExportSyncView(CrmAuthMixin, APIView):
    """POST — uruchom synchro portalu (Celery placeholder)."""

    def post(self, request, pk, export_id):
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)
        row = PropertyExport.objects.filter(pk=export_id, property=prop).first()
        if not row:
            return Response({"detail": "Nie znaleziono eksportu."}, status=404)
        if row.status == "disabled":
            return Response(
                {"detail": "Eksport wyłączony."},
                status=400,
            )
        row.status = "syncing"
        row.error_message = ""
        row.save(update_fields=["status", "error_message"])
        _enqueue(run_portal_sync, _schema_name(), row.id)
        return Response(
            PropertyExportSerializer(row).data,
            status=status.HTTP_202_ACCEPTED,
        )


class PropertyExportDetailView(CrmAuthMixin, APIView):
    """PATCH statusu (np. disabled) / GET."""

    def get(self, request, pk, export_id):
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)
        row = PropertyExport.objects.filter(pk=export_id, property=prop).first()
        if not row:
            return Response({"detail": "Nie znaleziono eksportu."}, status=404)
        return Response(PropertyExportSerializer(row).data)

    def patch(self, request, pk, export_id):
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)
        row = PropertyExport.objects.filter(pk=export_id, property=prop).first()
        if not row:
            return Response({"detail": "Nie znaleziono eksportu."}, status=404)
        serializer = PropertyExportSerializer(row, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        # Tylko status z requestu (portal read-only przez source)
        status_val = serializer.validated_data.get("status")
        if status_val:
            row.status = status_val
            row.save(update_fields=["status"])
        return Response(PropertyExportSerializer(row).data)
