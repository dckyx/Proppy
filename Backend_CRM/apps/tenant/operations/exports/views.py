"""Widoki eksportu ofert do portali: lista, synchronizacja i szczegóły."""

from __future__ import annotations

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.operations.exports.serializers import (
    DEFAULT_PORTALS,
    PropertyExportSerializer,
)
from apps.tenant.operations.models import PropertyExport
from apps.tenant.operations.valuation.views import _get_property
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin

NOT_ADMIN = {"detail": "Eksport na portale jest dostępny tylko dla administratora."}
NOT_ACTIVE = {"detail": "Na portale można wysłać tylko aktywne oferty."}



class PropertyExportsView(CrmAuthMixin, APIView):
    """
    GET  - statusy portali (plakietki).
    POST - upewnia się, że wpisy Otodom/OLX/Gratka istnieją.
    """

    def get(self, request, pk):
        if not user_is_admin(request.user):
            return Response(NOT_ADMIN, status=403)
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
        if not user_is_admin(request.user):
            return Response(NOT_ADMIN, status=403)
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)
        if prop.status != "active":
            return Response(NOT_ACTIVE, status=400)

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
    """POST robi synchronizację z portalem. Nie mamy integracji z API portali, więc nic nie zmienia."""

    def post(self, request, pk, export_id):
        if not user_is_admin(request.user):
            return Response(NOT_ADMIN, status=403)
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)
        if prop.status != "active":
            return Response(NOT_ACTIVE, status=400)
        row = PropertyExport.objects.filter(pk=export_id, property=prop).first()
        if not row:
            return Response({"detail": "Nie znaleziono eksportu."}, status=404)
        if row.status == "disabled":
            return Response(
                {"detail": "Eksport wyłączony."},
                status=400,
            )
        return Response(
            PropertyExportSerializer(row).data,
            status=status.HTTP_202_ACCEPTED,
        )


class PropertyExportDetailView(CrmAuthMixin, APIView):
    """PATCH zmienia status (np. disabled), a GET go zwraca."""

    def get(self, request, pk, export_id):
        if not user_is_admin(request.user):
            return Response(NOT_ADMIN, status=403)
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)
        row = PropertyExport.objects.filter(pk=export_id, property=prop).first()
        if not row:
            return Response({"detail": "Nie znaleziono eksportu."}, status=404)
        return Response(PropertyExportSerializer(row).data)

    def patch(self, request, pk, export_id):
        if not user_is_admin(request.user):
            return Response(NOT_ADMIN, status=403)
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)
        row = PropertyExport.objects.filter(pk=export_id, property=prop).first()
        if not row:
            return Response({"detail": "Nie znaleziono eksportu."}, status=404)
        serializer = PropertyExportSerializer(row, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        # bierzemy tylko status z żądania (portal jest tylko do odczytu)
        status_val = serializer.validated_data.get("status")
        if status_val:
            row.status = status_val
            row.save(update_fields=["status"])
        return Response(PropertyExportSerializer(row).data)
