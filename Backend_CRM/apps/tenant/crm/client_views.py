"""Widoki klientów, dopasowań i wniosków o usunięcie klienta."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.client_serializers import (
    AgentOptionSerializer,
    ClientDetailSerializer,
    ClientListSerializer,
    ClientRequirementSerializer,
    ClientWriteSerializer,
    MatchSerializer,
)
from apps.tenant.crm.matching import run_matching_for_client
from apps.tenant.crm.models import Client, ClientPropertyMatch, ClientRequirement
from apps.tenant.operations.notifications.events import client_deletion_decided, client_deletion_requested, emit
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin
from apps.tenant.properties.property_views import (
    can_edit_assigned,
    edit_denied_response,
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
    """Zwraca listę agentów, których można przypisać klientowi."""

    def get(self, request):
        qs = User.objects.filter(
            deleted_at__isnull=True, is_active=True, is_superuser=False
        ).order_by("last_name", "first_name")
        return Response({"results": AgentOptionSerializer(qs, many=True).data})


class ClientListCreateView(CrmAuthMixin, APIView):
    """Lista klientów i tworzenie nowego klienta (jest też krótka lista do wyboru właściciela)."""

    def get(self, request):
        qs = client_queryset().filter(deleted_at__isnull=True)

        # zgodność ze starym ClientOptionsView (?options=1 albo ?brief=1)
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
            # dopasowanie po częściach imienia i nazwiska ("Jan Kowalski" i "Kowalski Jan" to to samo)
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

        # wszyscy widzą wszystkich klientów biura, ale edytować może tylko przypisany agent albo admin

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
        # jeśli nikogo nie podano, przypisujemy zalogowanego agenta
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
        from apps.tenant.crm.models import DeletionRequest

        data = dict(ClientDetailSerializer(client).data)
        data["deletion_pending"] = DeletionRequest.objects.filter(
            kind="client", target_id=client.pk, status="pending"
        ).exists()
        return Response(data)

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
        if user_is_admin(request.user):
            client.deleted_at = timezone.now()
            client.save(update_fields=["deleted_at"])
            return Response(status=status.HTTP_204_NO_CONTENT)

        # agent sam nie usuwa klienta, tylko składa wniosek, który zatwierdza administrator
        from apps.tenant.crm.models import DeletionRequest

        req, created = DeletionRequest.objects.get_or_create(
            kind="client",
            target_id=client.pk,
            status="pending",
            defaults={
                "target_label": f"{client.first_name} {client.last_name}".strip(),
                "requested_by": request.user,
            },
        )
        if created:
            emit(client_deletion_requested, deletion_request=req, actor=request.user)
        return Response(
            {
                "pending_approval": True,
                "detail": "Wniosek o usunięcie klienta czeka na zatwierdzenie administratora.",
            },
            status=status.HTTP_202_ACCEPTED,
        )


class ClientRequirementView(CrmAuthMixin, APIView):
    """GET, PUT i PATCH wymagań klienta. Każdy klient ma jedne wymagania, więc zapis je dodaje albo aktualizuje."""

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
    """Uruchamia dopasowanie ofert dla klienta."""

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
        # dołączamy świeżą listę dopasowań klienta
        matches = match_queryset().filter(client=client)
        result["matches"] = MatchSerializer(matches, many=True).data
        return Response(result)


class MatchListView(CrmAuthMixin, APIView):
    """Skrzynka dopasowań, można filtrować po kliencie."""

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


def _selected_matches(ids):
    """Zwraca (dopasowania jednego klienta, odpowiedź z błędem) dla listy id z żądania."""
    if not isinstance(ids, list) or not ids:
        return None, Response({"detail": "Zaznacz co najmniej jedną ofertę."}, status=400)
    try:
        ids = [int(i) for i in ids][:20]
    except (TypeError, ValueError):
        return None, Response({"detail": "Nieprawidłowa lista ofert."}, status=400)
    matches = list(match_queryset().filter(pk__in=ids).order_by("-match_score"))
    if len(matches) != len(set(ids)):
        return None, Response({"detail": "Nie znaleziono części dopasowań."}, status=404)
    if any(m.client_id != matches[0].client_id for m in matches):
        return None, Response({"detail": "Oferty muszą dotyczyć jednego klienta."}, status=400)
    return matches, None


class MatchSendView(CrmAuthMixin, APIView):
    """POST wysyła klientowi e-mailem zaznaczone dopasowane oferty i oznacza je jako powiadomione."""

    def post(self, request):
        from apps.tenant.operations.notifications.client_mail import site_base_url
        from apps.tenant.operations.notifications.matches_mail import send_matches_email

        matches, failure = _selected_matches(request.data.get("match_ids"))
        if failure:
            return failure
        client = matches[0].client
        if not can_edit_assigned(request.user, client.agent_id):
            return edit_denied_response(
                "Ten klient jest przypisany do innego agenta - możesz go tylko przeglądać."
            )
        if not (client.email or "").strip():
            return Response({"detail": "Klient nie ma wpisanego adresu e-mail."}, status=400)
        note = str(request.data.get("message") or "").strip()[:1000]
        sent = send_matches_email(
            client,
            [m.property for m in matches],
            request.user,
            site_base_url(request),
            note,
        )
        if not sent:
            return Response(
                {"detail": "Nie udało się wysłać wiadomości. Spróbuj ponownie."}, status=502
            )
        ClientPropertyMatch.objects.filter(pk__in=[m.pk for m in matches]).update(
            is_notified=True, emailed_at=timezone.now()
        )
        return Response({"sent": len(matches), "email": client.email})


class MatchPdfView(CrmAuthMixin, APIView):
    """GET zwraca PDF z zaznaczonymi ofertami (?ids=1,2,3), zamiast wysyłki e-mailem."""

    def get(self, request):
        from django.http import HttpResponse

        from apps.tenant.crm.matches_pdf import build_matches_pdf, matches_pdf_filename
        from apps.tenant.operations.notifications.client_mail import site_base_url

        raw = [p for p in (request.query_params.get("ids") or "").split(",") if p.strip()]
        matches, failure = _selected_matches(raw)
        if failure:
            return failure
        ClientPropertyMatch.objects.filter(pk__in=[m.pk for m in matches]).update(
            is_notified=True, pdf_at=timezone.now()
        )
        data = build_matches_pdf(
            matches[0].client, [m.property for m in matches], site_base_url(request)
        )
        response = HttpResponse(data, content_type="application/pdf")
        name = matches_pdf_filename(matches[0].client)
        response["Content-Disposition"] = f'attachment; filename="{name}"'
        return response


class MatchDetailView(CrmAuthMixin, APIView):
    """Zmiana feedbacku albo flagi notified."""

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


class DeletionRequestListView(CrmAuthMixin, APIView):
    """Wnioski o usunięcie klienta, które czekają na decyzję. Admin widzi wszystkie, a agent tylko swoje."""

    def get(self, request):
        from apps.tenant.crm.models import DeletionRequest

        qs = DeletionRequest.objects.filter(kind="client", status="pending").select_related(
            "requested_by"
        )
        if not user_is_admin(request.user):
            qs = qs.filter(requested_by=request.user)
        rows = [
            {
                "id": r.id,
                "client_id": r.target_id,
                "label": r.target_label,
                "requested_by": (
                    f"{r.requested_by.first_name} {r.requested_by.last_name}".strip()
                    or r.requested_by.email
                    if r.requested_by
                    else ""
                ),
                "created_at": r.created_at,
            }
            for r in qs
        ]
        return Response({"results": rows, "count": len(rows)})


class DeletionRequestDecisionView(CrmAuthMixin, APIView):
    """Administrator zatwierdza wniosek (klient zostaje usunięty) albo go odrzuca."""

    def post(self, request, pk, decision):
        from apps.tenant.crm.models import DeletionRequest
        if not user_is_admin(request.user):
            return Response({"detail": "Tylko administrator biura."}, status=403)
        req = DeletionRequest.objects.filter(pk=pk, kind="client", status="pending").first()
        if req is None:
            return Response({"detail": "Nie znaleziono wniosku."}, status=404)
        approve = decision == "approve"
        client = None
        if approve:
            client = Client.objects.filter(pk=req.target_id, deleted_at__isnull=True).first()
            if client is not None:
                client.deleted_at = timezone.now()
                client.save(update_fields=["deleted_at"])
        req.status = "approved" if approve else "rejected"
        req.decided_by = request.user
        req.decided_at = timezone.now()
        req.save(update_fields=["status", "decided_by", "decided_at"])
        emit(
            client_deletion_decided,
            deletion_request=req,
            approved=approve,
            client=client,
            actor=request.user,
        )
        return Response({"id": req.id, "status": req.status})
