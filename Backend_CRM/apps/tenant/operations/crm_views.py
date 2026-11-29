"""Widoki CRM: wycena (Celery + poll), PDF, statusy portalowe."""

from __future__ import annotations

import threading
from datetime import timedelta

from django.conf import settings
from django.db import connection
from django.http import FileResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.operations.crm_serializers import (
    DEFAULT_PORTALS,
    PropertyExportSerializer,
    ValuationSerializer,
)
from apps.tenant.operations.models import PropertyExport, ValuationRecord
from apps.tenant.operations.pdf import valuation_pdf_path
from apps.tenant.operations.tasks import run_portal_sync, run_valuation_job
from apps.tenant.users.permissions import CrmAuthMixin
from apps.tenant.properties.property_views import crm_property_queryset
from apps.tenant.properties.models import Property


def _schema_name() -> str:
    return getattr(connection, "schema_name", None) or "public"


def _get_property(pk: int) -> Property | None:
    return crm_property_queryset().filter(pk=pk, deleted_at__isnull=True).first()


# Wycena starsza niż ten czas, wciąż "pending/running", oznacza martwe zadanie
# (np. wyłączony worker Celery) — kończymy ją błędem zamiast czekać w nieskończoność.
VALUATION_STALE_AFTER = timedelta(minutes=5)


def _expire_if_stale(record: ValuationRecord) -> ValuationRecord:
    waiting = record.job_status in ("pending", "running")
    if waiting and timezone.now() - record.calculation_date > VALUATION_STALE_AFTER:
        record.job_status = "failed"
        record.error_message = (
            "Wycena nie zakończyła się w ciągu 5 minut. Sprawdź, czy działa worker Celery."
        )
        record.save(update_fields=["job_status", "error_message"])
    return record


def _enqueue(task, *args):
    """
    Eager Celery blokowałby request (poll bezsensowny).
    W DEBUG/eager: wątek w tle; inaczej prawdziwy broker.
    """
    if getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False):
        threading.Thread(target=task, args=args, daemon=True).start()
    else:
        task.delay(*args)


class PropertyValuationView(CrmAuthMixin, APIView):
    """
    GET  — ostatnia wycena oferty (do polla).
    POST — uruchom job Celery (pending → running → succeeded + PDF).
    """

    def get(self, request, pk):
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)
        record = (
            ValuationRecord.objects.filter(property=prop)
            .order_by("-id")
            .first()
        )
        if not record:
            return Response(None)
        return Response(ValuationSerializer(_expire_if_stale(record)).data)

    def post(self, request, pk):
        prop = _get_property(pk)
        if not prop:
            return Response({"detail": "Nie znaleziono oferty."}, status=404)
        if prop.transaction_type != "sale":
            return Response(
                {"detail": "Wycena rynkowa jest dostępna tylko dla ofert sprzedaży."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Anuluj / oznacz poprzednie „wiszące” jako failed (opcjonalnie zostaw)
        ValuationRecord.objects.filter(
            property=prop, job_status__in=["pending", "running"]
        ).update(job_status="failed")

        record = ValuationRecord.objects.create(
            property=prop,
            job_status="pending",
            source="market_estimate",
            currency="PLN",
        )
        _enqueue(run_valuation_job, _schema_name(), record.id)
        return Response(
            ValuationSerializer(record).data,
            status=status.HTTP_202_ACCEPTED,
        )


class ValuationDetailView(CrmAuthMixin, APIView):
    """GET konkretnej wyceny — poll po id."""

    def get(self, request, pk):
        record = ValuationRecord.objects.filter(pk=pk).select_related("property").first()
        if not record:
            return Response({"detail": "Nie znaleziono wyceny."}, status=404)
        return Response(ValuationSerializer(_expire_if_stale(record)).data)


class ValuationPdfView(CrmAuthMixin, APIView):
    """GET — raport PDF wyceny (plik zwracany tylko zalogowanym użytkownikom biura)."""

    def get(self, request, pk):
        record = ValuationRecord.objects.filter(pk=pk).select_related("property").first()
        if not record or not record.pdf_url:
            return Response({"detail": "Raport nie jest jeszcze gotowy."}, status=404)

        path = valuation_pdf_path(_schema_name(), record.property_id, record.pk)
        if not path.exists():
            return Response({"detail": "Nie znaleziono pliku raportu."}, status=404)

        response = FileResponse(path.open("rb"), content_type="application/pdf")
        response["Content-Disposition"] = f'inline; filename="wycena-{record.pk}.pdf"'
        return response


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
