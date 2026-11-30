"""Widoki umów biura: lista, szczegóły, statusy i plik skanu."""

from __future__ import annotations

from pathlib import Path
import mimetypes

from django.db.models import Q
from django.http import HttpResponse
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.contract_serializers import (
    AgencyContractSerializer,
    CONTRACT_STATUS_TRANSITIONS,
)
from apps.tenant.crm.client_status import sync_client_status
from apps.tenant.crm.models import AgencyContract
from apps.tenant.operations.notifications.events import emit, entity_changed
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin
from apps.tenant.properties.storage import (
    UploadValidationError,
    delete_stored,
    download_stored,
    save_upload,
)



def contract_queryset(request):
    qs = AgencyContract.objects.select_related("agent", "client", "property").order_by(
        "-start_date", "-id"
    )
    if not user_is_admin(request.user):
        qs = qs.filter(Q(agent=request.user) | Q(client__agent=request.user))
    return qs


def _can_use_client(request, client) -> bool:
    return user_is_admin(request.user) or client.agent_id in (None, request.user.pk)


def _grant_role_from_contract(contract) -> None:
    """Klient jest tworzony z jedną rolą, a umowa drugiego rodzaju dokłada mu drugą."""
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
        sync_client_status(contract.client)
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
        from apps.tenant.operations.notifications.notify import snapshot_fields

        tracked = ["status", "contract_type", "commission_value", "client_id", "property_id"]
        old_snap = snapshot_fields(contract, tracked)
        serializer = AgencyContractSerializer(contract, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        refreshed = contract_queryset(request).get(pk=contract.pk)
        sync_client_status(refreshed.client)
        new_snap = snapshot_fields(refreshed, tracked)
        if old_snap != new_snap:
            emit(
                entity_changed,
                entity_type="Contract",
                instance=refreshed,
                old=old_snap,
                new=new_snap,
                actor=request.user,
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
    """Zmiana statusu umowy zgodnie z dozwolonymi przejściami."""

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
        sync_client_status(contract.client)
        return Response(
            AgencyContractSerializer(contract_queryset(request).get(pk=contract.pk)).data
        )


class ContractFileView(CrmAuthMixin, APIView):
    """
    Skan / PDF podpisanej umowy.
    GET - pobranie (tylko po zalogowaniu), POST - wgranie lub podmiana, DELETE - usunięcie.
    """

    def get(self, request, pk):
        contract = contract_queryset(request).filter(pk=pk).first()
        if not contract or not contract.file_name:
            return Response({"detail": "Umowa nie ma pliku."}, status=404)
        content = download_stored(contract.file_url)
        if content is None:
            return Response({"detail": "Nie udało się pobrać pliku."}, status=404)
        suffix = Path(contract.file_name).suffix.lower()
        content_type = mimetypes.guess_type(f"x{suffix}")[0] or "application/octet-stream"
        response = HttpResponse(content, content_type=content_type)
        # PDF i obrazy można podejrzeć w przeglądarce, a resztę zawsze się pobiera
        previewable = content_type == "application/pdf" or content_type.startswith("image/")
        disposition = "inline" if previewable else "attachment"
        response["Content-Disposition"] = f'{disposition}; filename="umowa-{contract.pk}{suffix}"'
        response["X-Content-Type-Options"] = "nosniff"
        response["Content-Security-Policy"] = "default-src 'none'; sandbox"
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
