"""Widoki wyceny oferty w panelu: uruchomienie, odczyt wyniku i PDF."""

from __future__ import annotations

from datetime import timedelta
import threading

from django.conf import settings
from django.db import connection
from django.http import FileResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.operations.valuation.serializers import ValuationSerializer
from apps.tenant.operations.models import ValuationRecord
from apps.tenant.operations.valuation.pdf import pdf_filename, valuation_pdf_path
from apps.tenant.operations.tasks import run_valuation_job
from apps.tenant.properties.models import Property
from apps.tenant.properties.property_views import crm_property_queryset
from apps.tenant.users.permissions import CrmAuthMixin



def _schema_name() -> str:
    return getattr(connection, "schema_name", None) or "public"


def _get_property(pk: int) -> Property | None:
    return crm_property_queryset().filter(pk=pk, deleted_at__isnull=True).first()


# jeśli wycena jest starsza niż ten czas i dalej ma status pending albo running, to znaczy, że zadanie nie działa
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
    """Eager w Celery blokowałby żądanie, więc wtedy uruchamiamy zadanie w osobnym wątku."""
    if getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False):
        threading.Thread(target=task, args=args, daemon=True).start()
    else:
        task.delay(*args)


class PropertyValuationView(CrmAuthMixin, APIView):
    """
    GET  - ostatnia wycena oferty (frontend sprawdza ją co chwilę).
    POST - uruchamia zadanie Celery (pending → running → succeeded + PDF).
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

        # poprzednie "wiszące" wyceny oznaczamy jako failed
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
    """GET zwraca konkretną wycenę po id (frontend sprawdza jej status)."""

    def get(self, request, pk):
        record = ValuationRecord.objects.filter(pk=pk).select_related("property").first()
        if not record:
            return Response({"detail": "Nie znaleziono wyceny."}, status=404)
        return Response(ValuationSerializer(_expire_if_stale(record)).data)


class ValuationPdfView(CrmAuthMixin, APIView):
    """GET zwraca raport PDF z wyceny (dostęp mają tylko zalogowani użytkownicy biura)."""

    def get(self, request, pk):
        record = ValuationRecord.objects.filter(pk=pk).select_related("property").first()
        if not record or not record.pdf_url:
            return Response({"detail": "Raport nie jest jeszcze gotowy."}, status=404)

        path = valuation_pdf_path(_schema_name(), record.property_id, record.pk)
        if not path.exists():
            return Response({"detail": "Nie znaleziono pliku raportu."}, status=404)

        response = FileResponse(path.open("rb"), content_type="application/pdf")
        name = pdf_filename(
            "wycena", record.property.owner, timezone.localtime(record.calculation_date)
        )
        response["Content-Disposition"] = f'inline; filename="{name}"'
        return response
