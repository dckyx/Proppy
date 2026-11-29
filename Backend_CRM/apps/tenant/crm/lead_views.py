"""Leady: lista, szczegóły, umawianie spotkania i konwersja na klienta."""

from __future__ import annotations

import logging

from django.db.models import Q
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.calendar_views import (
    _email_client,
    _notify_appointment,
    _truthy,
    appointment_queryset,
)
from apps.tenant.crm.client_views import client_queryset
from apps.tenant.crm.pipeline_serializers import AppointmentSerializer, LeadSerializer
from apps.tenant.crm.client_serializers import ClientDetailSerializer
from apps.tenant.crm.models import Client
from apps.tenant.crm.models import Lead
from apps.tenant.operations.notifications.events import emit, lead_created
from apps.tenant.properties.property_views import can_edit_assigned, edit_denied_response
from apps.tenant.users.permissions import CrmAuthMixin

logger = logging.getLogger(__name__)


def lead_queryset():
    return Lead.objects.select_related("property", "property__agent").order_by("-id")


def _lead_denied(request, lead):
    """403, gdy lead należy do opiekuna innej oferty (admin może wszystko)."""
    if can_edit_assigned(request.user, lead.property.agent_id):
        return None
    return edit_denied_response(
        "Ten lead należy do opiekuna oferty - możesz go tylko przeglądać."
    )


def _split_name(name: str) -> tuple[str, str]:
    parts = (name or "").strip().split(None, 1)
    first = parts[0] if parts else "Klient"
    last = parts[1] if len(parts) > 1 else "-"
    return first[:100], last[:100]


class LeadListCreateView(CrmAuthMixin, APIView):
    """Skrzynka leadów ze strony publicznej (+ ręczne dodanie)."""

    def get(self, request):
        qs = lead_queryset()

        status_filter = (request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)

        property_id = request.query_params.get("property")
        if property_id:
            qs = qs.filter(property_id=property_id)

        agent_id = request.query_params.get("agent")
        if agent_id == "me":
            qs = qs.filter(property__agent_id=request.user.pk)
        elif agent_id:
            qs = qs.filter(property__agent_id=agent_id)

        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(name__icontains=q)
                | Q(email__icontains=q)
                | Q(phone__icontains=q)
                | Q(message__icontains=q)
                | Q(property__title__icontains=q)
            )

        rows = list(qs[:300])
        return Response(
            {"results": LeadSerializer(rows, many=True).data, "count": len(rows)}
        )

    def post(self, request):
        serializer = LeadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        lead = serializer.save()
        emit(lead_created, lead=lead, source="manual")
        return Response(
            LeadSerializer(lead_queryset().get(pk=lead.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class LeadDetailView(CrmAuthMixin, APIView):
    def _get(self, pk):
        return lead_queryset().filter(pk=pk).first()

    def get(self, request, pk):
        lead = self._get(pk)
        if not lead:
            return Response({"detail": "Nie znaleziono leada."}, status=404)
        return Response(LeadSerializer(lead).data)

    def patch(self, request, pk):
        lead = self._get(pk)
        if not lead:
            return Response({"detail": "Nie znaleziono leada."}, status=404)
        denied = _lead_denied(request, lead)
        if denied:
            return denied
        serializer = LeadSerializer(lead, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(LeadSerializer(lead_queryset().get(pk=lead.pk)).data)

    def delete(self, request, pk):
        """Usuwa zrealizowany (skonwertowany) lead; klient z niego zostaje."""
        lead = self._get(pk)
        if not lead:
            return Response({"detail": "Nie znaleziono leada."}, status=404)
        denied = _lead_denied(request, lead)
        if denied:
            return denied
        if lead.status != "converted":
            return Response(
                {"detail": "Usunąć można tylko zrealizowane leady."}, status=400
            )
        lead.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


def _convert_lead(lead, agent) -> Client:
    """Tworzy klienta (kupującego) z leada i oznacza lead jako skonwertowany."""
    first_name, last_name = _split_name(lead.name)
    notes_parts = []
    if lead.message:
        notes_parts.append(lead.message)
    if lead.property_id:
        notes_parts.append(
            f"Lead z oferty #{lead.property_id}: {lead.property.title}"
        )
    client = Client.objects.create(
        first_name=first_name,
        last_name=last_name,
        email=lead.email or "",
        phone=lead.phone or "",
        is_buyer=True,
        is_seller=False,
        status="active",
        agent=agent,
        notes="\n\n".join(notes_parts),
    )
    lead.status = "converted"
    lead.client = client
    lead.save(update_fields=["status", "client"])
    return client


def _client_for_lead(lead, agent) -> Client:
    """Klient tego leada: powiązany, dopasowany po e-mailu/telefonie albo nowy."""
    if lead.client_id and lead.client.deleted_at is None:
        return lead.client
    if lead.status == "converted":
        # Lead skonwertowany przed dodaniem powiązania: szukamy klienta po kontakcie
        match = Client.objects.filter(deleted_at__isnull=True)
        if lead.email:
            found = match.filter(email__iexact=lead.email).first()
        elif lead.phone:
            found = match.filter(phone=lead.phone).first()
        else:
            found = None
        if found:
            lead.client = found
            lead.save(update_fields=["client"])
            return found
    return _convert_lead(lead, agent)


class LeadScheduleView(CrmAuthMixin, APIView):
    """Umawia spotkanie z autorem leada prosto z okna leada.

    W jednym kroku: klient z leada (utworzony, jeśli jeszcze go nie ma), spotkanie
    dotyczące oferty z leada i - na życzenie - e-mail do klienta z terminem.
    """

    def post(self, request, pk):
        from django.db import transaction

        lead = lead_queryset().select_related("client").filter(pk=pk).first()
        if not lead:
            return Response({"detail": "Nie znaleziono leada."}, status=404)
        denied = _lead_denied(request, lead)
        if denied:
            return denied
        if lead.status == "lost":
            return Response(
                {"detail": "Lead jest oznaczony jako utracony."}, status=400
            )
        meeting_type = str(request.data.get("meeting_type") or "viewing")
        if meeting_type not in {"viewing", "meeting", "call"}:
            return Response({"detail": "Nieprawidłowy rodzaj spotkania."}, status=400)

        with transaction.atomic():
            client = _client_for_lead(lead, request.user)
            serializer = AppointmentSerializer(
                data={
                    "client": client.pk,
                    "property": lead.property_id,
                    "start_time": request.data.get("start_time"),
                    "end_time": request.data.get("end_time"),
                    "meeting_type": meeting_type,
                    "status": "scheduled",
                }
            )
            serializer.is_valid(raise_exception=True)
            serializer.validated_data["agent"] = request.user
            appt = serializer.save()
        appt = appointment_queryset().get(pk=appt.pk)
        _notify_appointment(appt, "created", request.user)
        client_sent = None
        if _truthy(request.data.get("notify_client")):
            client_sent = _email_client(request, appt, "created")
            appt = appointment_queryset().get(pk=appt.pk)
        data = dict(AppointmentSerializer(appt).data)
        data["client_email_sent"] = client_sent
        lead = lead_queryset().get(pk=lead.pk)
        return Response(
            {
                "lead": LeadSerializer(lead).data,
                "client": client.pk,
                "appointment": data,
            },
            status=status.HTTP_201_CREATED,
        )


class LeadConvertView(CrmAuthMixin, APIView):
    """Konwersja leada → Client (kupujący, active)."""

    def post(self, request, pk):
        lead = lead_queryset().filter(pk=pk).first()
        if not lead:
            return Response({"detail": "Nie znaleziono leada."}, status=404)
        denied = _lead_denied(request, lead)
        if denied:
            return denied
        if lead.status == "converted":
            return Response(
                {"detail": "Lead jest już skonwertowany."},
                status=400,
            )

        client = _convert_lead(lead, request.user)
        return Response(
            {
                "lead": LeadSerializer(lead).data,
                "client": ClientDetailSerializer(
                    client_queryset().get(pk=client.pk)
                ).data,
            }
        )
