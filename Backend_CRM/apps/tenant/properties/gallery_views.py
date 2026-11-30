"""Widoki galerii zdjęć oferty: dodawanie, kolejność i zdjęcie główne."""

from __future__ import annotations

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.properties.models import Property, PropertyGallery
from apps.tenant.properties.property_views import _property_edit_denied
from apps.tenant.properties.public_serializers import PropertyGallerySerializer
from apps.tenant.properties.storage import (
    UploadValidationError,
    delete_stored,
    delete_stored_variants,
    save_upload,
)
from apps.tenant.users.permissions import CrmAuthMixin



class GalleryListCreateView(CrmAuthMixin, APIView):
    def get(self, request, pk):
        prop = Property.objects.filter(pk=pk, deleted_at__isnull=True).first()
        if prop is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        items = prop.gallery.order_by("order_num", "id")
        return Response(PropertyGallerySerializer(items, many=True).data)

    def post(self, request, pk):
        denied = _property_edit_denied(request, pk)
        if denied:
            return denied
        prop = Property.objects.filter(pk=pk, deleted_at__isnull=True).first()
        if prop is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        uploaded = request.FILES.get("file") or request.FILES.get("image")
        if not uploaded:
            return Response(
                {"detail": "Dołącz plik."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        from apps.tenant.properties.site_prefs import watermark_config

        wm, wm_logo = watermark_config()
        try:
            saved = save_upload(
                request,
                uploaded,
                folder=f"properties/{pk}/gallery",
                kind="gallery",
                watermark=wm,
                watermark_logo=wm_logo,
            )
        except UploadValidationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        max_order = (
            prop.gallery.order_by("-order_num").values_list("order_num", flat=True).first()
            or 0
        )
        is_main = not prop.gallery.exists()
        if request.data.get("is_main") in {"1", "true", True, "True"}:
            prop.gallery.update(is_main=False)
            is_main = True
        item = PropertyGallery.objects.create(
            property=prop,
            image_url=saved["url"],
            is_main=is_main,
            order_num=max_order + 1,
            file_size=saved["size"],
            mime_type=saved["mime"],
            variants=saved["variants"],
            watermark_url=saved.get("watermark_url", ""),
        )
        if is_main:
            others = prop.gallery.exclude(pk=item.pk).order_by("order_num", "id")
            _sync_main_first(pk, [item.pk, *others.values_list("pk", flat=True)])
            item.refresh_from_db()
        return Response(
            PropertyGallerySerializer(item).data,
            status=status.HTTP_201_CREATED,
        )


def _sync_main_first(property_id, ordered_ids):
    """Ustawia kolejność zdjęć według `ordered_ids`, a zdjęciem głównym zostaje zawsze pierwsze z listy."""
    rows = {g.pk: g for g in PropertyGallery.objects.filter(property_id=property_id)}
    ids = [i for i in ordered_ids if i in rows]
    ids += [i for i in rows if i not in ids]
    for idx, gid in enumerate(ids):
        row = rows[gid]
        want_main = idx == 0
        if row.order_num != idx or row.is_main != want_main:
            PropertyGallery.objects.filter(pk=gid).update(order_num=idx, is_main=want_main)


class GalleryDetailView(CrmAuthMixin, APIView):
    def patch(self, request, pk, gid):
        denied = _property_edit_denied(request, pk)
        if denied:
            return denied
        item = PropertyGallery.objects.filter(property_id=pk, pk=gid).first()
        if item is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        if "is_main" in request.data and request.data.get("is_main") in {
            True,
            "true",
            "1",
            1,
            "True",
        }:
            PropertyGallery.objects.filter(property_id=pk).update(is_main=False)
            item.is_main = True
        if "order_num" in request.data:
            try:
                item.order_num = int(request.data.get("order_num"))
            except (TypeError, ValueError):
                pass
        item.save()
        if item.is_main:
            # zdjęcie główne idzie na początek galerii
            rest = (
                PropertyGallery.objects.filter(property_id=pk)
                .exclude(pk=item.pk)
                .order_by("order_num", "id")
                .values_list("pk", flat=True)
            )
            _sync_main_first(pk, [item.pk, *rest])
            item.refresh_from_db()
        return Response(PropertyGallerySerializer(item).data)

    def delete(self, request, pk, gid):
        denied = _property_edit_denied(request, pk)
        if denied:
            return denied
        item = PropertyGallery.objects.filter(property_id=pk, pk=gid).first()
        if item is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        was_main = item.is_main
        stored, variants = item.image_url, item.variants
        marked = item.watermark_url
        item.delete()
        delete_stored(stored)
        delete_stored_variants(stored, variants)
        if marked:
            delete_stored(marked)
            delete_stored_variants(marked, variants)
        if was_main:
            nxt = (
                PropertyGallery.objects.filter(property_id=pk)
                .order_by("order_num", "id")
                .first()
            )
            if nxt:
                nxt.is_main = True
                nxt.save(update_fields=["is_main"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class GalleryReorderView(CrmAuthMixin, APIView):
    def post(self, request, pk):
        denied = _property_edit_denied(request, pk)
        if denied:
            return denied
        order = request.data.get("order") or request.data.get("ids") or []
        if not isinstance(order, list) or not order:
            return Response(
                {"detail": "Podaj order: [id, id, …]."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        _sync_main_first(pk, [int(g) for g in order if str(g).isdigit()])
        items = PropertyGallery.objects.filter(property_id=pk).order_by("order_num", "id")
        return Response(PropertyGallerySerializer(items, many=True).data)
