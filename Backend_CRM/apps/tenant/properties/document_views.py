"""Widoki dokumentów oferty (pliki publiczne i prywatne)."""

from __future__ import annotations

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.properties.models import Property, PropertyDocument
from apps.tenant.properties.property_views import _property_edit_denied
from apps.tenant.properties.public_serializers import PropertyDocumentSerializer
from apps.tenant.properties.storage import (
    UploadValidationError,
    delete_stored,
    save_upload,
)
from apps.tenant.users.permissions import CrmAuthMixin



class DocumentListCreateView(CrmAuthMixin, APIView):
    CATEGORIES = {
        "floor_plan",
        "energy_cert",
        "land_register",
        "mpzp",
        "wz",
        "other",
    }

    def get(self, request, pk):
        prop = Property.objects.filter(pk=pk, deleted_at__isnull=True).first()
        if prop is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(
            PropertyDocumentSerializer(prop.documents.order_by("-id"), many=True).data
        )

    def post(self, request, pk):
        denied = _property_edit_denied(request, pk)
        if denied:
            return denied
        prop = Property.objects.filter(pk=pk, deleted_at__isnull=True).first()
        if prop is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        uploaded = request.FILES.get("file") or request.FILES.get("document")
        if not uploaded:
            return Response(
                {"detail": "Dołącz plik."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        category = (request.data.get("category") or "other").strip()
        if category not in self.CATEGORIES:
            category = "other"
        is_public = request.data.get("is_public") in {True, "true", "1", 1, "True"}
        try:
            saved = save_upload(
                request,
                uploaded,
                folder=f"properties/{pk}/documents",
                kind="document",
            )
        except UploadValidationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        doc = PropertyDocument.objects.create(
            property=prop,
            file_name=saved["name"],
            file_url=saved["url"],
            category=category,
            is_public=is_public,
            file_size=saved["size"],
            mime_type=saved["mime"],
        )
        return Response(
            PropertyDocumentSerializer(doc).data,
            status=status.HTTP_201_CREATED,
        )


class DocumentDetailView(CrmAuthMixin, APIView):
    def patch(self, request, pk, did):
        denied = _property_edit_denied(request, pk)
        if denied:
            return denied
        doc = PropertyDocument.objects.filter(property_id=pk, pk=did).first()
        if doc is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        if "category" in request.data:
            cat = (request.data.get("category") or "").strip()
            if cat in DocumentListCreateView.CATEGORIES:
                doc.category = cat
        if "is_public" in request.data:
            doc.is_public = request.data.get("is_public") in {
                True,
                "true",
                "1",
                1,
                "True",
            }
        if "name" in request.data and request.data.get("name"):
            doc.file_name = str(request.data.get("name"))[:255]
        doc.save()
        return Response(PropertyDocumentSerializer(doc).data)

    def delete(self, request, pk, did):
        denied = _property_edit_denied(request, pk)
        if denied:
            return denied
        doc = PropertyDocument.objects.filter(property_id=pk, pk=did).first()
        if doc is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        stored = doc.file_url
        doc.delete()
        delete_stored(stored)
        return Response(status=status.HTTP_204_NO_CONTENT)
