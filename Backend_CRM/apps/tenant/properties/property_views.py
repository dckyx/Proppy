"""Oferty w panelu: lista, szczegóły, status, przywracanie i słowniki."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.db.models import Prefetch, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.models import Client
from apps.tenant.dictionaries.models import (
    AdditionalFeature,
    HeatingType,
    MediaType,
    PropertyMedia,
    SecurityType,
)
from apps.tenant.properties.crm_serializers import (
    CrmPropertyDetailSerializer,
    CrmPropertyListSerializer,
    CrmPropertyWriteSerializer,
    STATUS_TRANSITIONS,
)
from apps.tenant.properties.property_writer import (
    create_typed_property,
    missing_for_activation,
    update_typed_property,
)
from apps.tenant.properties.models import Property, PropertyGallery
from apps.tenant.operations.notifications.events import emit, entity_changed
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin

User = get_user_model()


DICT_SEEDS = {
    "heating": [
        "Miejskie",
        "Gazowe",
        "Elektryczne",
        "Piec węglowy",
        "Pompa ciepła",
        "Kominek",
    ],
    "media": ["Prąd", "Woda", "Gaz", "Kanalizacja", "Internet światłowodowy"],
    "security": ["Domofon", "Monitoring", "Ochrona", "Rolety antywłamaniowe", "Alarm"],
    "features": [
        "Balkon",
        "Taras",
        "Ogród",
        "Winda",
        "Piwnica",
        "Garaż",
        "Miejsce parkingowe",
        "Klimatyzacja",
    ],
}


def crm_property_queryset():
    return (
        Property.objects.select_related(
            "location",
            "owner",
            "agent",
            "propertyflat",
            "propertyhouse",
            "propertyplot",
        )
        .prefetch_related(
            Prefetch(
                "gallery",
                queryset=PropertyGallery.objects.order_by("order_num", "id"),
            ),
            Prefetch(
                "media_links",
                queryset=PropertyMedia.objects.select_related("media_type"),
            ),
            "documents",
            "heating",
            "security",
            "features",
        )
        .order_by("-id")
    )


def can_edit_assigned(user, agent_id) -> bool:
    """Admin edytuje wszystko; agent - rekordy przypisane do niego lub bez agenta."""
    return user_is_admin(user) or agent_id in (None, user.pk)


def edit_denied_response(message: str) -> Response:
    return Response({"detail": message}, status=status.HTTP_403_FORBIDDEN)


def _property_edit_denied(request, pk):
    """403, gdy oferta jest przypisana do innego agenta (nieistniejąca - przepuszczamy)."""
    row = Property.objects.filter(pk=pk).values_list("agent_id", flat=True)[:1]
    if not row:
        return None
    if can_edit_assigned(request.user, row[0]):
        return None
    return edit_denied_response(
        "Ta oferta jest przypisana do innego agenta - możesz ją tylko przeglądać."
    )


def _ensure_owner(request, owner_id):
    if owner_id:
        client = Client.objects.filter(pk=owner_id, deleted_at__isnull=True).first()
        if client:
            return client
    # Praca inżynierska: jeśli brak właściciela — bierz lub utwórz klienta-sprzedawcę agenta
    client = (
        Client.objects.filter(
            agent=request.user, is_seller=True, deleted_at__isnull=True
        )
        .order_by("id")
        .first()
    )
    if client:
        return client
    return Client.objects.create(
        agent=request.user,
        first_name="Właściciel",
        last_name="Tymczasowy",
        email="",
        phone="",
        is_buyer=False,
        is_seller=True,
        status="active",
    )


def _ensure_agent(request, agent_id):
    if agent_id:
        user = User.objects.filter(pk=agent_id, deleted_at__isnull=True, is_active=True).first()
        if user:
            return user
    return request.user


def _ensure_dict(model, names):
    """Uzupełnia słownik i usuwa duplikaty nazw (Strict Mode może wywołać seed dwa razy)."""
    existing = set(model.objects.values_list("name", flat=True))
    for name in names:
        if name not in existing:
            model.objects.get_or_create(name=name)
            existing.add(name)

    # Zostaw wpis z najmniejszym id, resztę scal
    seen: dict[str, int] = {}
    for row in model.objects.order_by("id").only("id", "name"):
        keeper_id = seen.get(row.name)
        if keeper_id is None:
            seen[row.name] = row.id
            continue
        _remap_dict_fk(model, from_id=row.id, to_id=keeper_id)
        model.objects.filter(pk=row.id).delete()


def _remap_dict_fk(model, *, from_id: int, to_id: int) -> None:
    """Przenosi powiązania ofert z duplikatu słownika na właściwy wpis."""
    if model is MediaType:
        for link in list(PropertyMedia.objects.filter(media_type_id=from_id)):
            if PropertyMedia.objects.filter(
                property_id=link.property_id, media_type_id=to_id
            ).exists():
                link.delete()
            else:
                link.media_type_id = to_id
                link.save(update_fields=["media_type_id"])
        return

    field_name = {
        HeatingType: "heating",
        SecurityType: "security",
        AdditionalFeature: "features",
    }.get(model)
    if not field_name:
        return

    keeper = model.objects.filter(pk=to_id).first()
    dup = model.objects.filter(pk=from_id).first()
    if not keeper or not dup:
        return

    # Domyślna nazwa odwrotna M2M bez related_name to property_set
    related = getattr(dup, "property_set", None)
    if related is None:
        return
    for prop in list(related.all()):
        manager = getattr(prop, field_name)
        manager.add(keeper)
        manager.remove(dup)


class PropertyListCreateView(CrmAuthMixin, APIView):
    def get(self, request):
        qs = crm_property_queryset()

        include_deleted = request.query_params.get("include_deleted") in {
            "1",
            "true",
            "yes",
        }
        only_deleted = request.query_params.get("only_deleted") in {"1", "true", "yes"}
        archived = request.query_params.get("archived")  # filtr archiwum: include, only, exclude

        if only_deleted:
            if not user_is_admin(request.user):
                return Response(
                    {"detail": "Tylko administrator widzi usunięte oferty."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            qs = qs.filter(deleted_at__isnull=False)
        elif include_deleted:
            if not user_is_admin(request.user):
                return Response(
                    {"detail": "Tylko administrator widzi usunięte oferty."},
                    status=status.HTTP_403_FORBIDDEN,
                )
        else:
            qs = qs.filter(deleted_at__isnull=True)

        if archived == "only":
            qs = qs.filter(status="archived")
        elif archived == "include":
            pass
        else:
            # Domyślnie ukryj archiwum, chyba że status= w query
            status_param = (request.query_params.get("status") or "").strip().lower()
            if not status_param:
                qs = qs.exclude(status="archived")

        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(title__icontains=q)
                | Q(description__icontains=q)
                | Q(location__city__icontains=q)
                | Q(location__street__icontains=q)
            )

        for key in ("property_type", "transaction_type", "status"):
            val = request.query_params.get(key)
            if val:
                qs = qs.filter(**{key: val})

        city = request.query_params.get("city")
        if city:
            qs = qs.filter(location__city__icontains=city)

        agent = request.query_params.get("agent")
        if agent == "me":
            qs = qs.filter(agent_id=request.user.pk)
        elif agent and str(agent).isdigit():
            qs = qs.filter(agent_id=int(agent))

        owner = request.query_params.get("owner")
        if owner and str(owner).isdigit():
            qs = qs.filter(owner_id=int(owner))

        # Wszyscy widzą oferty biura (agent=me zawęża do własnych); edycja - tylko przypisany/admin.

        from apps.tenant.properties.heat import annotate_heat

        results = CrmPropertyListSerializer(annotate_heat(qs), many=True).data
        return Response(
            {
                "count": len(results),
                "next": None,
                "previous": None,
                "results": results,
            }
        )

    def post(self, request):
        ser = CrmPropertyWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        owner = _ensure_owner(request, data.get("owner"))
        if not owner.is_seller:
            owner.is_seller = True
            owner.save(update_fields=["is_seller"])
        agent = _ensure_agent(request, data.get("agent"))
        prop = create_typed_property(owner=owner, agent=agent, data=data)
        prop = crm_property_queryset().get(pk=prop.pk)
        return Response(
            CrmPropertyDetailSerializer(prop).data,
            status=status.HTTP_201_CREATED,
        )


class PropertyDetailView(CrmAuthMixin, APIView):
    def get_object(self, pk, *, allow_deleted=False):
        qs = crm_property_queryset()
        if not allow_deleted:
            qs = qs.filter(deleted_at__isnull=True)
        return qs.filter(pk=pk).first()

    def get(self, request, pk):
        from apps.tenant.properties.heat import annotate_heat

        allow = user_is_admin(request.user)
        qs = crm_property_queryset()
        if not allow:
            qs = qs.filter(deleted_at__isnull=True)
        prop = annotate_heat(qs.filter(pk=pk)).first()
        if prop is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(CrmPropertyDetailSerializer(prop).data)

    def patch(self, request, pk):
        denied = _property_edit_denied(request, pk)
        if denied:
            return denied
        prop = self.get_object(pk)
        if prop is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        raw = request.data
        if type(raw).__name__ == "QueryDict":
            incoming = {k: raw.get(k) for k in raw.keys()}
        elif isinstance(raw, dict):
            incoming = dict(raw)
        else:
            incoming = dict(raw)

        payload = {
            "property_type": prop.property_type,
            "transaction_type": prop.transaction_type,
            "status": prop.status,
            "title": prop.title,
            "description": prop.description,
            "area": float(prop.area),
            "price": float(prop.price),
            "currency": prop.currency,
            **incoming,
        }
        ser = CrmPropertyWriteSerializer(data=payload)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data

        from apps.tenant.operations.notifications.notify import snapshot_fields

        old_snap = snapshot_fields(
            prop, ["title", "status", "price", "area", "agent_id", "owner_id"]
        )

        if "owner" in incoming:
            prop.owner = _ensure_owner(request, data.get("owner"))
            prop.save(update_fields=["owner"])
        if "agent" in incoming:
            prop.agent = _ensure_agent(request, data.get("agent"))
            prop.save(update_fields=["agent"])

        update_typed_property(prop, data)
        # Ponowne pobranie — odpowiedź bez przestarzałego prefetch
        prop = crm_property_queryset().get(pk=pk)
        new_snap = snapshot_fields(
            prop, ["title", "status", "price", "area", "agent_id", "owner_id"]
        )
        if old_snap != new_snap:
            emit(
                entity_changed,
                entity_type="Property",
                instance=prop,
                old=old_snap,
                new=new_snap,
                actor=request.user,
            )
        return Response(CrmPropertyDetailSerializer(prop).data)

    def delete(self, request, pk):
        denied = _property_edit_denied(request, pk)
        if denied:
            return denied
        """Miękkie usunięcie (deleted_at). Przywracanie — osobny endpoint dla admina."""
        prop = self.get_object(pk)
        if prop is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        prop.deleted_at = timezone.now()
        prop.save(update_fields=["deleted_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PropertyRestoreView(CrmAuthMixin, APIView):
    def post(self, request, pk):
        if not user_is_admin(request.user):
            return Response(
                {"detail": "Tylko administrator może przywracać oferty."},
                status=status.HTTP_403_FORBIDDEN,
            )
        prop = crm_property_queryset().filter(pk=pk).first()
        if prop is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        prop.deleted_at = None
        prop.save(update_fields=["deleted_at"])
        return Response(CrmPropertyDetailSerializer(prop).data)


class PropertyStatusView(CrmAuthMixin, APIView):
    def post(self, request, pk):
        denied = _property_edit_denied(request, pk)
        if denied:
            return denied
        prop = crm_property_queryset().filter(pk=pk, deleted_at__isnull=True).first()
        if prop is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        new_status = (request.data.get("status") or "").strip().lower()
        allowed = STATUS_TRANSITIONS.get(prop.status, set())
        if new_status not in allowed:
            return Response(
                {
                    "detail": f"Niedozwolona zmiana {prop.status} → {new_status}.",
                    "allowed": sorted(allowed),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Wyjście ze szkicu (poza archiwizacją) wymaga kompletu podstawowych danych.
        if prop.status == "draft" and new_status != "archived":
            missing = missing_for_activation(prop)
            if missing:
                return Response(
                    {
                        "detail": "Uzupełnij ofertę przed zmianą statusu. Brakuje: "
                        + ", ".join(missing)
                        + ".",
                        "missing": missing,
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        prop.status = new_status
        prop.save(update_fields=["status"])
        prop = crm_property_queryset().get(pk=prop.pk)
        return Response(CrmPropertyDetailSerializer(prop).data)


class DictionaryListView(CrmAuthMixin, APIView):
    KIND_MAP = {
        "heating": (HeatingType, DICT_SEEDS["heating"]),
        "media": (MediaType, DICT_SEEDS["media"]),
        "security": (SecurityType, DICT_SEEDS["security"]),
        "features": (AdditionalFeature, DICT_SEEDS["features"]),
    }

    def get(self, request, kind):
        entry = self.KIND_MAP.get(kind)
        if not entry:
            return Response({"detail": "Unknown dictionary."}, status=404)
        model, seeds = entry
        _ensure_dict(model, seeds)
        rows = list(model.objects.order_by("name").values("id", "name"))
        return Response({"results": rows})
