"""Widoki API CRM: klienci, wymagania, matching, lista agentów."""

from __future__ import annotations

import logging

import mimetypes
from pathlib import Path

from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.crm_serializers import (
    CONTRACT_STATUS_TRANSITIONS,
    AgencyContractSerializer,
    AgentOptionSerializer,
    ClientDetailSerializer,
    ClientListSerializer,
    ClientRequirementSerializer,
    ClientWriteSerializer,
    MatchSerializer,
)
from apps.tenant.crm.matching import run_matching_for_client
from apps.tenant.crm.models import (
    AgencyContract,
    Client,
    ClientPropertyMatch,
    ClientRequirement,
)
from apps.tenant.properties.crm_views import (
    CrmAuthMixin,
    _is_admin,
    can_edit_assigned,
    edit_denied_response,
)
from apps.tenant.properties.storage import (
    UploadValidationError,
    delete_stored,
    download_stored,
    save_upload,
)

User = get_user_model()


def client_queryset():
    return (
        Client.objects.select_related("agent", "requirements")
        .annotate(_matches_count=Count("matches"))
        .order_by("last_name", "first_name", "id")
    )


def match_queryset():
    return (
        ClientPropertyMatch.objects.select_related(
            "client",
            "client__requirements",
            "property",
            "property__location",
            "property__propertyflat",
        )
        .prefetch_related("property__gallery")
        .order_by("-match_score", "-id")
    )


class AgentOptionsView(CrmAuthMixin, APIView):
    """Lista agentów do przypisania klienta."""

    def get(self, request):
        qs = User.objects.filter(
            deleted_at__isnull=True, is_active=True, is_superuser=False
        ).order_by("last_name", "first_name")
        return Response({"results": AgentOptionSerializer(qs, many=True).data})


class ClientListCreateView(CrmAuthMixin, APIView):
    """Lista / tworzenie klientów (oraz krótka lista pod select właściciela)."""

    def get(self, request):
        qs = client_queryset().filter(deleted_at__isnull=True)

        # Kompatybilność ze starym ClientOptionsView (?options=1 albo ?brief=1)
        brief = request.query_params.get("options") in {"1", "true"} or request.query_params.get(
            "brief"
        ) in {"1", "true"}

        q = (request.query_params.get("q") or "").strip()
        if q:
            name_q = (
                Q(first_name__icontains=q)
                | Q(last_name__icontains=q)
                | Q(email__icontains=q)
                | Q(phone__icontains=q)
            )
            # „Jan Kowalski” / „Kowalski Jan” — dopasowanie po częściach imienia i nazwiska
            parts = [p for p in q.split() if p]
            if len(parts) >= 2:
                first, last = parts[0], parts[-1]
                name_q |= Q(first_name__icontains=first, last_name__icontains=last)
                name_q |= Q(first_name__icontains=last, last_name__icontains=first)
            qs = qs.filter(name_q)

        status_filter = (request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)

        role = (request.query_params.get("role") or "").strip()
        if role == "buyer":
            qs = qs.filter(is_buyer=True)
        elif role == "seller":
            qs = qs.filter(is_seller=True)

        agent_id = request.query_params.get("assigned_agent") or request.query_params.get(
            "agent"
        )
        if agent_id == "me":
            qs = qs.filter(agent_id=request.user.pk)
        elif agent_id:
            qs = qs.filter(agent_id=agent_id)

        # Wszyscy widzą wszystkich klientów biura; edycja - tylko przypisany/admin.

        if brief:
            rows = [
                {
                    "id": c.id,
                    "first_name": c.first_name,
                    "last_name": c.last_name,
                    "email": c.email,
                    "phone": c.phone,
                    "is_seller": c.is_seller,
                }
                for c in qs[:200]
            ]
            return Response({"results": rows, "count": len(rows)})

        data = ClientListSerializer(qs[:500], many=True).data
        return Response({"results": data, "count": len(data)})

    def post(self, request):
        serializer = ClientWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # Domyślnie przypisz bieżącego agenta, jeśli nie podano
        agent = serializer.validated_data.get("agent")
        if agent is None and "agent" not in request.data and "assigned_agent" not in request.data:
            serializer.validated_data["agent"] = request.user
        client = serializer.save()
        return Response(
            ClientDetailSerializer(client_queryset().get(pk=client.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class ClientDetailView(CrmAuthMixin, APIView):
    def _get(self, request, pk):
        return client_queryset().filter(pk=pk).first()

    def get(self, request, pk):
        client = self._get(request, pk)
        if not client or client.deleted_at:
            return Response({"detail": "Nie znaleziono klienta."}, status=404)
        return Response(ClientDetailSerializer(client).data)

    def patch(self, request, pk):
        client = self._get(request, pk)
        if not client or client.deleted_at:
            return Response({"detail": "Nie znaleziono klienta."}, status=404)
        if not can_edit_assigned(request.user, client.agent_id):
            return edit_denied_response(
                "Ten klient jest przypisany do innego agenta - możesz go tylko przeglądać."
            )
        serializer = ClientWriteSerializer(client, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            ClientDetailSerializer(client_queryset().get(pk=client.pk)).data
        )

    def delete(self, request, pk):
        client = self._get(request, pk)
        if not client or client.deleted_at:
            return Response({"detail": "Nie znaleziono klienta."}, status=404)
        if not can_edit_assigned(request.user, client.agent_id):
            return edit_denied_response(
                "Ten klient jest przypisany do innego agenta - możesz go tylko przeglądać."
            )
        client.deleted_at = timezone.now()
        client.save(update_fields=["deleted_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class ClientRequirementView(CrmAuthMixin, APIView):
    """GET / PUT / PATCH wymagań klienta (OneToOne — upsert)."""

    def _client(self, request, pk):
        return Client.objects.filter(pk=pk, deleted_at__isnull=True).first()

    def get(self, request, pk):
        client = self._client(request, pk)
        if not client:
            return Response({"detail": "Nie znaleziono klienta."}, status=404)
        try:
            req = client.requirements
        except ClientRequirement.DoesNotExist:
            return Response(None)
        return Response(ClientRequirementSerializer(req).data)

    def put(self, request, pk):
        return self._upsert(request, pk, partial=False)

    def patch(self, request, pk):
        return self._upsert(request, pk, partial=True)

    def _upsert(self, request, pk, *, partial: bool):
        client = self._client(request, pk)
        if not client:
            return Response({"detail": "Nie znaleziono klienta."}, status=404)
        if not can_edit_assigned(request.user, client.agent_id):
            return edit_denied_response(
                "Ten klient jest przypisany do innego agenta - możesz go tylko przeglądać."
            )

        try:
            instance = client.requirements
        except ClientRequirement.DoesNotExist:
            instance = None

        serializer = ClientRequirementSerializer(
            instance, data=request.data, partial=partial
        )
        serializer.is_valid(raise_exception=True)
        if instance is None:
            req = ClientRequirement.objects.create(
                client=client, **serializer.validated_data
            )
        else:
            for key, value in serializer.validated_data.items():
                setattr(instance, key, value)
            instance.save()
            req = instance
        return Response(ClientRequirementSerializer(req).data)


class ClientRunMatchingView(CrmAuthMixin, APIView):
    """
    Uruchamia matching dla klienta.
    Synchronicznie (thesis-simple), ale odpowiedź ma status=completed
    — FE pokazuje spinner / stan „w toku”.
    """

    def post(self, request, pk):
        client = Client.objects.filter(pk=pk, deleted_at__isnull=True).first()
        if not client:
            return Response({"detail": "Nie znaleziono klienta."}, status=404)
        if not can_edit_assigned(request.user, client.agent_id):
            return edit_denied_response(
                "Ten klient jest przypisany do innego agenta - możesz go tylko przeglądać."
            )

        if not client.is_buyer:
            return Response(
                {"detail": "Dopasowanie jest dostępne tylko dla klientów kupujących."},
                status=400,
            )

        result = run_matching_for_client(client)
        # Dołącz świeżą listę matchy klienta
        matches = match_queryset().filter(client=client)
        result["matches"] = MatchSerializer(matches, many=True).data
        return Response(result)


class MatchListView(CrmAuthMixin, APIView):
    """Skrzynka dopasowań — filtr po kliencie / notified / feedback."""

    def get(self, request):
        qs = match_queryset()

        client_id = request.query_params.get("client")
        if client_id:
            qs = qs.filter(client_id=client_id)

        notified = request.query_params.get("notified")
        if notified in {"1", "true", "True"}:
            qs = qs.filter(is_notified=True)
        elif notified in {"0", "false", "False"}:
            qs = qs.filter(is_notified=False)

        feedback = (request.query_params.get("feedback") or "").strip()
        if feedback == "none":
            qs = qs.filter(Q(client_feedback="") | Q(client_feedback__isnull=True))
        elif feedback:
            qs = qs.filter(client_feedback=feedback)

        min_score = request.query_params.get("min_score")
        if min_score:
            try:
                qs = qs.filter(match_score__gte=int(min_score))
            except ValueError:
                pass

        rows = list(qs[:300])
        return Response(
            {"results": MatchSerializer(rows, many=True).data, "count": len(rows)}
        )


class MatchDetailView(CrmAuthMixin, APIView):
    """Aktualizacja feedbacku / flagi notified."""

    def _get(self, request, pk):
        return match_queryset().filter(pk=pk).first()

    def get(self, request, pk):
        match = self._get(request, pk)
        if not match:
            return Response({"detail": "Nie znaleziono dopasowania."}, status=404)
        return Response(MatchSerializer(match).data)

    def patch(self, request, pk):
        match = self._get(request, pk)
        if not match:
            return Response({"detail": "Nie znaleziono dopasowania."}, status=404)
        if not can_edit_assigned(request.user, match.client.agent_id):
            return edit_denied_response(
                "Ten klient jest przypisany do innego agenta - możesz go tylko przeglądać."
            )
        serializer = MatchSerializer(match, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(MatchSerializer(match).data)


# --- Pipeline: leady, zadania, spotkania, oględziny ---

from datetime import datetime

from django.utils.dateparse import parse_datetime

from apps.tenant.crm.crm_serializers import (
    AppointmentSerializer,
    LeadSerializer,
    PropertyViewingSerializer,
    TaskSerializer,
)
from apps.tenant.crm.models import Appointment, Lead, PropertyViewing, Task

logger = logging.getLogger(__name__)


def _parse_dt(value):
    if not value:
        return None
    if isinstance(value, datetime):
        return value
    dt = parse_datetime(str(value))
    if dt is None:
        try:
            dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except ValueError:
            return None
    return dt


def lead_queryset():
    return Lead.objects.select_related("property").order_by("-id")


def task_queryset():
    return Task.objects.select_related(
        "agent", "client", "property"
    ).order_by("is_completed", "due_date", "-id")


def appointment_queryset():
    return Appointment.objects.select_related(
        "agent", "client", "property", "viewing"
    ).order_by("start_time", "id")


def viewing_queryset():
    return PropertyViewing.objects.select_related(
        "agent", "client", "property", "appointment"
    ).order_by("-viewing_date", "-id")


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
        try:
            from apps.tenant.operations.notify import notify_staff

            prop = lead.property
            notify_staff(
                title="Nowy lead",
                message=f"{lead.name}"
                + (f": {prop.title}" if prop else ""),
                type="lead",
                link_url=f"/crm/leads?id={lead.pk}",
                extra_user=getattr(prop, "agent", None) if prop else None,
            )
        except Exception:  # noqa: BLE001
            logger.warning("Powiadomienie o leadzie nie zostało wysłane", exc_info=True)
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
        serializer = LeadSerializer(lead, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(LeadSerializer(lead_queryset().get(pk=lead.pk)).data)


class LeadConvertView(CrmAuthMixin, APIView):
    """Konwersja leada → Client (kupujący, active)."""

    def post(self, request, pk):
        lead = lead_queryset().filter(pk=pk).first()
        if not lead:
            return Response({"detail": "Nie znaleziono leada."}, status=404)
        if lead.status == "converted":
            return Response(
                {"detail": "Lead jest już skonwertowany."},
                status=400,
            )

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
            agent=request.user,
            notes="\n\n".join(notes_parts),
        )
        lead.status = "converted"
        lead.save(update_fields=["status"])
        return Response(
            {
                "lead": LeadSerializer(lead).data,
                "client": ClientDetailSerializer(
                    client_queryset().get(pk=client.pk)
                ).data,
            }
        )


class TaskListCreateView(CrmAuthMixin, APIView):
    def get(self, request):
        qs = task_queryset()
        if not _is_admin(request.user):
            qs = qs.filter(agent=request.user)

        completed = request.query_params.get("completed")
        if completed in {"1", "true", "True"}:
            qs = qs.filter(is_completed=True)
        elif completed in {"0", "false", "False"}:
            qs = qs.filter(is_completed=False)

        client_id = request.query_params.get("client")
        if client_id:
            qs = qs.filter(client_id=client_id)
        property_id = request.query_params.get("property")
        if property_id:
            qs = qs.filter(property_id=property_id)
        agent_id = request.query_params.get("agent")
        if agent_id:
            qs = qs.filter(agent_id=agent_id)

        rows = list(qs[:300])
        return Response(
            {"results": TaskSerializer(rows, many=True).data, "count": len(rows)}
        )

    def post(self, request):
        data = dict(request.data)
        serializer = TaskSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("agent") is None:
            serializer.validated_data["agent"] = request.user
        task = serializer.save()
        return Response(
            TaskSerializer(task_queryset().get(pk=task.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class TaskDetailView(CrmAuthMixin, APIView):
    def _get(self, request, pk):
        qs = task_queryset().filter(pk=pk)
        if not _is_admin(request.user):
            qs = qs.filter(agent=request.user)
        return qs.first()

    def get(self, request, pk):
        task = self._get(request, pk)
        if not task:
            return Response({"detail": "Nie znaleziono zadania."}, status=404)
        return Response(TaskSerializer(task).data)

    def patch(self, request, pk):
        task = self._get(request, pk)
        if not task:
            return Response({"detail": "Nie znaleziono zadania."}, status=404)
        serializer = TaskSerializer(task, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(TaskSerializer(task_queryset().get(pk=task.pk)).data)

    def delete(self, request, pk):
        task = self._get(request, pk)
        if not task:
            return Response({"detail": "Nie znaleziono zadania."}, status=404)
        task.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AppointmentListCreateView(CrmAuthMixin, APIView):
    def get(self, request):
        qs = appointment_queryset()
        if not _is_admin(request.user):
            qs = qs.filter(agent=request.user)

        status_filter = (request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)

        client_id = request.query_params.get("client")
        if client_id:
            qs = qs.filter(client_id=client_id)
        property_id = request.query_params.get("property")
        if property_id:
            qs = qs.filter(property_id=property_id)

        from_dt = _parse_dt(request.query_params.get("from"))
        to_dt = _parse_dt(request.query_params.get("to"))
        if from_dt:
            qs = qs.filter(end_time__gte=from_dt)
        if to_dt:
            qs = qs.filter(start_time__lte=to_dt)

        rows = list(qs[:500])
        return Response(
            {
                "results": AppointmentSerializer(rows, many=True).data,
                "count": len(rows),
            }
        )

    def post(self, request):
        serializer = AppointmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("agent") is None:
            serializer.validated_data["agent"] = request.user
        appt = serializer.save()
        return Response(
            AppointmentSerializer(appointment_queryset().get(pk=appt.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class AppointmentDetailView(CrmAuthMixin, APIView):
    def _get(self, request, pk):
        qs = appointment_queryset().filter(pk=pk)
        if not _is_admin(request.user):
            qs = qs.filter(agent=request.user)
        return qs.first()

    def get(self, request, pk):
        appt = self._get(request, pk)
        if not appt:
            return Response({"detail": "Nie znaleziono spotkania."}, status=404)
        return Response(AppointmentSerializer(appt).data)

    def patch(self, request, pk):
        appt = self._get(request, pk)
        if not appt:
            return Response({"detail": "Nie znaleziono spotkania."}, status=404)
        serializer = AppointmentSerializer(appt, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            AppointmentSerializer(appointment_queryset().get(pk=appt.pk)).data
        )

    def delete(self, request, pk):
        appt = self._get(request, pk)
        if not appt:
            return Response({"detail": "Nie znaleziono spotkania."}, status=404)
        appt.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ViewingListCreateView(CrmAuthMixin, APIView):
    def get(self, request):
        qs = viewing_queryset()
        if not _is_admin(request.user):
            qs = qs.filter(agent=request.user)

        status_filter = (request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)
        client_id = request.query_params.get("client")
        if client_id:
            qs = qs.filter(client_id=client_id)
        property_id = request.query_params.get("property")
        if property_id:
            qs = qs.filter(property_id=property_id)

        rows = list(qs[:300])
        return Response(
            {
                "results": PropertyViewingSerializer(rows, many=True).data,
                "count": len(rows),
            }
        )

    def post(self, request):
        serializer = PropertyViewingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("agent") is None:
            serializer.validated_data["agent"] = request.user
        viewing = serializer.save()
        return Response(
            PropertyViewingSerializer(viewing_queryset().get(pk=viewing.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class ViewingDetailView(CrmAuthMixin, APIView):
    def _get(self, request, pk):
        qs = viewing_queryset().filter(pk=pk)
        if not _is_admin(request.user):
            qs = qs.filter(agent=request.user)
        return qs.first()

    def get(self, request, pk):
        viewing = self._get(request, pk)
        if not viewing:
            return Response({"detail": "Nie znaleziono oględzin."}, status=404)
        return Response(PropertyViewingSerializer(viewing).data)

    def patch(self, request, pk):
        viewing = self._get(request, pk)
        if not viewing:
            return Response({"detail": "Nie znaleziono oględzin."}, status=404)
        serializer = PropertyViewingSerializer(
            viewing, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            PropertyViewingSerializer(viewing_queryset().get(pk=viewing.pk)).data
        )

    def delete(self, request, pk):
        viewing = self._get(request, pk)
        if not viewing:
            return Response({"detail": "Nie znaleziono oględzin."}, status=404)
        if viewing.appointment_id:
            viewing.appointment.delete()  # kaskadowo usuwa też oględziny
        else:
            viewing.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)



# --- Umowy pośrednictwa ---
#
# Admin widzi wszystkie umowy; agent — umowy swoich klientów i te, które sam zawarł.


def contract_queryset(request):
    qs = AgencyContract.objects.select_related("agent", "client", "property").order_by(
        "-start_date", "-id"
    )
    if not _is_admin(request.user):
        qs = qs.filter(Q(agent=request.user) | Q(client__agent=request.user))
    return qs


def _can_use_client(request, client) -> bool:
    return _is_admin(request.user) or client.agent_id in (None, request.user.pk)


def _grant_role_from_contract(contract) -> None:
    """Klient tworzony jest z jedną rolą; umowa drugiego rodzaju dokłada mu drugą."""
    field = "is_seller" if contract.client_role == "seller" else "is_buyer"
    client = contract.client
    if not getattr(client, field):
        setattr(client, field, True)
        client.save(update_fields=[field])


class ContractListCreateView(CrmAuthMixin, APIView):
    def get(self, request):
        qs = contract_queryset(request)

        status_filter = (request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)
        client_id = request.query_params.get("client")
        if client_id:
            qs = qs.filter(client_id=client_id)
        property_id = request.query_params.get("property")
        if property_id:
            qs = qs.filter(property_id=property_id)
        agent_id = request.query_params.get("agent")
        if agent_id:
            qs = qs.filter(agent_id=agent_id)
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(client__first_name__icontains=q)
                | Q(client__last_name__icontains=q)
                | Q(property__title__icontains=q)
                | Q(contract_type__icontains=q)
                | Q(file_name__icontains=q)
            )

        rows = list(qs[:300])
        return Response(
            {
                "results": AgencyContractSerializer(rows, many=True).data,
                "count": len(rows),
            }
        )

    def post(self, request):
        serializer = AgencyContractSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not _can_use_client(request, serializer.validated_data["client"]):
            return Response({"detail": "To nie jest Twój klient."}, status=403)
        if serializer.validated_data.get("agent") is None:
            serializer.validated_data["agent"] = request.user
        contract = serializer.save()
        _grant_role_from_contract(contract)
        return Response(
            AgencyContractSerializer(contract_queryset(request).get(pk=contract.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class ContractDetailView(CrmAuthMixin, APIView):
    def get(self, request, pk):
        contract = contract_queryset(request).filter(pk=pk).first()
        if not contract:
            return Response({"detail": "Nie znaleziono umowy."}, status=404)
        return Response(AgencyContractSerializer(contract).data)

    def patch(self, request, pk):
        contract = contract_queryset(request).filter(pk=pk).first()
        if not contract:
            return Response({"detail": "Nie znaleziono umowy."}, status=404)
        from apps.tenant.operations.notify import snapshot_fields, write_audit

        tracked = ["status", "contract_type", "commission_value", "client_id", "property_id"]
        old_snap = snapshot_fields(contract, tracked)
        serializer = AgencyContractSerializer(contract, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        refreshed = contract_queryset(request).get(pk=contract.pk)
        new_snap = snapshot_fields(refreshed, tracked)
        if old_snap != new_snap:
            write_audit(
                user=request.user,
                event_type="update",
                entity_type="Contract",
                entity_id=refreshed.pk,
                old_value=old_snap,
                new_value=new_snap,
            )
        return Response(AgencyContractSerializer(refreshed).data)

    def delete(self, request, pk):
        contract = contract_queryset(request).filter(pk=pk).first()
        if not contract:
            return Response({"detail": "Nie znaleziono umowy."}, status=404)
        stored = contract.file_url if contract.file_name else None
        contract.delete()
        delete_stored(stored)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ContractStatusView(CrmAuthMixin, APIView):
    """Zmiana statusu umowy wg dozwolonych przejść."""

    def post(self, request, pk):
        contract = contract_queryset(request).filter(pk=pk).first()
        if not contract:
            return Response({"detail": "Nie znaleziono umowy."}, status=404)

        next_status = (request.data.get("status") or "").strip()
        allowed = CONTRACT_STATUS_TRANSITIONS.get(contract.status, set())
        if next_status not in allowed:
            return Response(
                {
                    "detail": f"Niedozwolone przejście: {contract.status} → {next_status}.",
                    "allowed_transitions": sorted(allowed),
                },
                status=400,
            )
        contract.status = next_status
        contract.save(update_fields=["status"])
        return Response(
            AgencyContractSerializer(contract_queryset(request).get(pk=contract.pk)).data
        )


class ContractFileView(CrmAuthMixin, APIView):
    """
    Skan / PDF podpisanej umowy.
    GET — pobranie (tylko po zalogowaniu), POST — wgranie lub podmiana, DELETE — usunięcie.
    """

    def get(self, request, pk):
        contract = contract_queryset(request).filter(pk=pk).first()
        if not contract or not contract.file_name:
            return Response({"detail": "Umowa nie ma pliku."}, status=404)
        content = download_stored(contract.file_url)
        if content is None:
            return Response({"detail": "Nie udało się pobrać pliku."}, status=404)
        content_type = mimetypes.guess_type(contract.file_name)[0] or "application/octet-stream"
        response = HttpResponse(content, content_type=content_type)
        response["Content-Disposition"] = f'inline; filename="umowa-{contract.pk}{Path(contract.file_name).suffix}"'
        return response

    def post(self, request, pk):
        contract = contract_queryset(request).filter(pk=pk).first()
        if not contract:
            return Response({"detail": "Nie znaleziono umowy."}, status=404)
        uploaded = request.FILES.get("file")
        if not uploaded:
            return Response({"detail": "Dołącz plik."}, status=400)
        try:
            saved = save_upload(
                request, uploaded, folder=f"contracts/{contract.pk}", kind="document"
            )
        except UploadValidationError as exc:
            return Response({"detail": str(exc)}, status=400)

        previous = contract.file_url if contract.file_name else None
        contract.file_url = saved["url"]
        contract.file_name = saved["name"]
        contract.save(update_fields=["file_url", "file_name"])
        delete_stored(previous)
        return Response(AgencyContractSerializer(contract).data)

    def delete(self, request, pk):
        contract = contract_queryset(request).filter(pk=pk).first()
        if not contract:
            return Response({"detail": "Nie znaleziono umowy."}, status=404)
        stored = contract.file_url if contract.file_name else None
        contract.file_url = ""
        contract.file_name = ""
        contract.save(update_fields=["file_url", "file_name"])
        delete_stored(stored)
        return Response(AgencyContractSerializer(contract).data)
