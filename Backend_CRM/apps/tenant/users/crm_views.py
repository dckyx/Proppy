"""Widoki CRM: zespół biura (lista, edycja, zaproszenia, avatar S3)."""

from __future__ import annotations

import secrets
import string

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin, user_is_owner
from apps.tenant.users.platform_sync import is_platform_superuser
from apps.tenant.properties.storage import (
    UploadValidationError,
    delete_stored,
    resolve_media_url,
    save_upload,
)

User = get_user_model()
ROLE_CHOICES = {"admin", "user"}


_DELETED_PREFIX = "deleted+"


def _suggest_free_email(email: str) -> str:
    """jan.kowalski@x.pl zajęty -> jan.kowalski2@x.pl (pierwszy wolny numer)."""
    local, _, domain = email.partition("@")
    n = 2
    while User.objects.filter(email__iexact=f"{local}{n}@{domain}").exists():
        n += 1
    return f"{local}{n}@{domain}"


def _release_identity(user):
    """Zwalnia e-mail i login usuniętego konta, by dało się ich użyć ponownie."""
    if not user.email.startswith(_DELETED_PREFIX):
        user.email = f"{_DELETED_PREFIX}{user.pk}+{user.email}"[:254]
    if not user.username.startswith(_DELETED_PREFIX):
        user.username = f"{_DELETED_PREFIX}{user.pk}+{user.username}"[:150]


def _restore_identity(user):
    """Odtwarza e-mail/login sprzed usunięcia. Zwraca False, gdy adres jest już zajęty."""
    prefix = f"{_DELETED_PREFIX}{user.pk}+"
    email = user.email[len(prefix):] if user.email.startswith(prefix) else user.email
    username = (
        user.username[len(prefix):] if user.username.startswith(prefix) else user.username
    )
    others = User.objects.exclude(pk=user.pk)
    if email and others.filter(email__iexact=email).exists():
        return False
    if others.filter(username__iexact=username).exists():
        return False
    user.email = email
    user.username = username
    return True


def _require_admin(request):
    if not user_is_admin(request.user):
        return Response(
            {"detail": "Tylko administrator biura."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


def _temp_password(length: int = 12) -> str:
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


def _serialize_user(user, *, admin: bool) -> dict:
    photo = resolve_media_url(user.photo_url, private=False)
    data = {
        "id": user.id,
        "first_name": user.first_name or "",
        "last_name": user.last_name or "",
        "email": user.email or "",
        "phone": getattr(user, "phone", None) or "",
        "photo_url": photo,
        "role": user.role,
        "position": getattr(user, "position", "") or "",
    }
    if admin:
        data.update(
            {
                "is_owner": bool(user.is_owner),
                "username": user.username,
                "is_active": user.is_active,
                "date_joined": user.date_joined,
                "deleted_at": user.deleted_at,
                "personal_email": user.personal_email,
                "must_change_password": user.must_change_password,
            }
        )
    return data


SUPERUSER_READONLY = {"detail": "Konto SUPERUSER jest tylko do odczytu - jego danych nie można zmieniać."}


def _superuser_locked(user) -> Response | None:
    """Ukryte konto SUPERUSER (wejście administratora platformy) nie podlega edycji ani usuwaniu."""
    if user is not None and is_platform_superuser(user):
        return Response(SUPERUSER_READONLY, status=status.HTTP_403_FORBIDDEN)
    return None


ONLY_OWNER_ADMINS = {
    "detail": "Tylko właściciel biura może nadawać i odbierać uprawnienia administratora."
}


ROLE_PLATFORM_ONLY = {
    "detail": "Uprawnień (roli administratora) nie zmienia się w CRM. "
    "Robi to superadmin platformy w panelu platformy."
}
DELETE_PLATFORM_ONLY = {
    "detail": "Kont użytkowników nie usuwa się w CRM. Robi to superadmin platformy w panelu platformy."
}


def _admin_change_denied(request, user, data) -> Response | None:
    """
    Reguły właściciela biura:
      * konta właściciela nie zmienia nikt inny, a on sam nie może przestać być adminem,
      * uprawnienia innych administratorów (rola, aktywność, przywracanie) zmienia tylko właściciel,
      * administratora ustanawia tylko właściciel.
    """
    actor_owner = user_is_owner(request.user)
    own = user.pk == request.user.pk
    if "role" in data and (data["role"] or "").strip() != user.role:
        return Response(ROLE_PLATFORM_ONLY, status=status.HTTP_403_FORBIDDEN)
    if user.is_owner and not own:
        return Response(
            {"detail": "Konto właściciela biura może zmieniać tylko on sam."},
            status=status.HTTP_403_FORBIDDEN,
        )
    if user.is_owner and own:
        if "role" in data and (data["role"] or "").strip() != "admin":
            return Response(
                {"detail": "Właściciel biura musi pozostać administratorem."}, status=400
            )
        if "is_active" in data and not bool(data["is_active"]):
            return Response(
                {"detail": "Konta właściciela biura nie można dezaktywować."}, status=400
            )
    if actor_owner:
        return None
    touches_access = any(k in data for k in ("role", "is_active", "deleted_at"))
    if user.role == "admin" and not own and touches_access:
        return Response(ONLY_OWNER_ADMINS, status=status.HTTP_403_FORBIDDEN)
    if "role" in data and (data["role"] or "").strip() == "admin" and user.role != "admin":
        return Response(ONLY_OWNER_ADMINS, status=status.HTTP_403_FORBIDDEN)
    return None


class TeamInviteSerializer(serializers.Serializer):
    email = serializers.EmailField()
    # Prywatny adres: tam trafiają dane logowania i przypomnienia hasła
    personal_email = serializers.EmailField()
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True)
    role = serializers.ChoiceField(choices=["admin", "user"], default="user")


class TeamUserListView(CrmAuthMixin, APIView):
    """
    GET — każdy zalogowany: publiczne pola; admin: pełne + filtr usuniętych.
    """

    def get(self, request):
        admin = user_is_admin(request.user)
        include_deleted = request.query_params.get("include_deleted") in {
            "1",
            "true",
            "True",
        }
        only_deleted = request.query_params.get("only_deleted") in {
            "1",
            "true",
            "True",
        }

        # Konta operatorów platformy (superużytkownicy) są niewidoczne dla zespołu biura.
        qs = User.objects.filter(is_superuser=False).order_by(
            "role", "last_name", "first_name", "id"
        )
        if admin and only_deleted:
            qs = qs.filter(deleted_at__isnull=False)
        elif admin and include_deleted:
            pass
        else:
            qs = qs.filter(deleted_at__isnull=True)

        active = request.query_params.get("is_active")
        if admin and active in {"1", "true", "True"}:
            qs = qs.filter(is_active=True)
        elif admin and active in {"0", "false", "False"}:
            qs = qs.filter(is_active=False)

        role = (request.query_params.get("role") or "").strip()
        if role in ROLE_CHOICES:
            qs = qs.filter(role=role)

        rows = list(qs[:200])
        return Response(
            {
                "results": [_serialize_user(u, admin=admin) for u in rows],
                "count": len(rows),
            }
        )


class TeamInviteView(CrmAuthMixin, APIView):
    """Tworzy konto agenta z tymczasowym hasłem (zwrócone raz w odpowiedzi)."""

    def post(self, request):
        denied = _require_admin(request)
        if denied:
            return denied
        ser = TeamInviteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        data = ser.validated_data
        if data.get("role") == "admin":
            return Response(ROLE_PLATFORM_ONLY, status=status.HTTP_403_FORBIDDEN)
        email = data["email"].strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            suggested = _suggest_free_email(email)
            return Response(
                {
                    "detail": (
                        "Użytkownik z tym e-mailem już istnieje (np. tak samo "
                        f"nazwani pracownicy). Proponowany wolny adres: {suggested}"
                    ),
                    "suggested_email": suggested,
                },
                status=400,
            )
        password = _temp_password()
        username = email.split("@")[0][:100] or "agent"
        base = username
        n = 1
        while User.objects.filter(username=username).exists():
            username = f"{base}{n}"[:150]
            n += 1

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            first_name=(data.get("first_name") or "").strip(),
            last_name=(data.get("last_name") or "").strip(),
            phone=(data.get("phone") or "").strip(),
            role=data.get("role") or "user",
            is_active=True,
        )
        user.personal_email = data["personal_email"].strip().lower()
        user.must_change_password = True
        user.save(update_fields=["personal_email", "must_change_password"])

        from apps.tenant.users import mail

        sent = mail.send_account_created(user, password, mail.login_url(request))
        payload = _serialize_user(user, admin=True)
        payload["email_sent"] = sent
        # Hasło pokazujemy administratorowi tylko, gdy wiadomość nie wyszła.
        if not sent:
            payload["temporary_password"] = password
        return Response(payload, status=status.HTTP_201_CREATED)


class TeamUserDetailView(CrmAuthMixin, APIView):
    def patch(self, request, pk):
        admin = user_is_admin(request.user)
        user = User.objects.filter(pk=pk).first()
        if not user:
            return Response({"detail": "Nie znaleziono użytkownika."}, status=404)
        if user.deleted_at and not admin:
            return Response({"detail": "Nie znaleziono użytkownika."}, status=404)
        locked = _superuser_locked(user)
        if locked:
            return locked

        # Agent: tylko własne konto, ograniczony zestaw pól
        if not admin:
            if user.pk != request.user.pk:
                return Response(
                    {"detail": "Możesz edytować tylko własne dane."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if user.deleted_at:
                return Response({"detail": "Nie znaleziono użytkownika."}, status=404)

        data = request.data if isinstance(request.data, dict) else {}
        if admin:
            denied = _admin_change_denied(request, user, data)
            if denied:
                return denied

        for field in ("first_name", "last_name", "phone"):
            if field in data:
                setattr(user, field, (data[field] or "").strip())
        # Stanowisko ustawia wyłącznie administrator (także sobie).
        # Własne powiadomienia e-mail: właściciel konta lub administrator
        if admin or user.pk == request.user.pk:
            for flag in ("email_notify_appointments", "email_notify_leads"):
                if flag in data:
                    setattr(user, flag, bool(data[flag]))
        if admin and "position" in data:
            user.position = str(data["position"] or "").strip()[:120]

        own = user.pk == request.user.pk
        if (admin or own) and "personal_email" in data:
            personal = (data["personal_email"] or "").strip().lower()
            # Na ten adres trafiają resety haseł, więc własną zmianę
            # potwierdzamy hasłem (chroni przed przejęciem przez cudzą sesję).
            if own and personal != (user.personal_email or "") and not (
                request.user.check_password(str(data.get("current_password") or ""))
            ):
                return Response(
                    {"detail": "Podaj poprawne obecne hasło, aby zmienić prywatny e-mail."},
                    status=400,
                )
            if personal:
                try:
                    serializers.EmailField().run_validation(personal)
                except serializers.ValidationError:
                    return Response(
                        {"detail": "Nieprawidłowy prywatny adres e-mail."},
                        status=400,
                    )
            user.personal_email = personal

        if admin:
            if "role" in data:
                role = (data["role"] or "").strip()
                if role not in ROLE_CHOICES:
                    return Response({"detail": "Nieprawidłowa rola."}, status=400)
                if user.role == "admin" and role != "admin":
                    other_admins = (
                        User.objects.filter(
                            role="admin",
                            is_active=True,
                            deleted_at__isnull=True,
                        )
                        .exclude(pk=user.pk)
                        .exists()
                    )
                    if not other_admins:
                        return Response(
                            {"detail": "Nie można usunąć ostatniego administratora."},
                            status=400,
                        )
                user.role = role

            if "is_active" in data:
                active = bool(data["is_active"])
                if user.pk == request.user.pk and not active:
                    return Response(
                        {"detail": "Nie możesz dezaktywować własnego konta."},
                        status=400,
                    )
                user.is_active = active

            # Przywrócenie usuniętego (admin)
            if "deleted_at" in data and data["deleted_at"] is None and user.deleted_at:
                if not _restore_identity(user):
                    return Response(
                        {
                            "detail": (
                                "Nie można przywrócić konta: jego e-mail lub login "
                                "został w międzyczasie użyty przez innego użytkownika."
                            )
                        },
                        status=409,
                    )
                user.deleted_at = None

        user.save()
        return Response(_serialize_user(user, admin=admin))

    def delete(self, request, pk):
        """Konta usuwa superadmin platformy (panel platformy), nie admin biura."""
        return Response(DELETE_PLATFORM_ONLY, status=status.HTTP_403_FORBIDDEN)


def _agent_offers(user):
    """Oferty (nieusunięte, także archiwalne) prowadzone przez użytkownika."""
    from apps.tenant.properties.models import Property

    return Property.objects.filter(agent=user, deleted_at__isnull=True)


def _person_name(user) -> str:
    return f"{user.first_name} {user.last_name}".strip() or user.email


def deletion_blocked(user):
    """Odpowiedź z błędem, jeśli konta nie wolno usunąć (właściciel, ostatni admin)."""
    if user.is_owner:
        return Response(
            {"detail": "Konta właściciela biura nie można usunąć."}, status=403
        )
    if user.role == "admin":
        other_admins = (
            User.objects.filter(role="admin", is_active=True, deleted_at__isnull=True)
            .exclude(pk=user.pk)
            .exists()
        )
        if not other_admins:
            return Response(
                {"detail": "Nie można usunąć ostatniego administratora."},
                status=400,
            )
    return None


def resolve_offer_assignments(user, data) -> tuple[dict[int, int] | None, Response | None]:
    """
    Komu przypisać oferty usuwanego użytkownika. Ciało żądania:
      {"mode": "all", "agent": <id>}  - wszystkie oferty do jednego agenta,
      {"mode": "individual", "assignments": {"<id oferty>": <id agenta>, ...}}
    Każda oferta musi dostać nowego agenta, inaczej błąd 400.
    """
    data = data if isinstance(data, dict) else {}
    offers = list(_agent_offers(user))
    if not offers:
        return {}, None
    candidates = {
        u.pk
        for u in User.objects.filter(is_active=True, deleted_at__isnull=True).exclude(
            pk=user.pk
        )
    }

    def valid(value):
        try:
            return int(value) if int(value) in candidates else None
        except (TypeError, ValueError):
            return None

    mode = data.get("mode")
    if mode == "all":
        agent = valid(data.get("agent"))
        if agent is None:
            return None, Response(
                {"detail": "Wybierz agenta, który przejmie oferty."}, status=400
            )
        return {o.pk: agent for o in offers}, None
    if mode == "individual":
        raw = data.get("assignments")
        raw = raw if isinstance(raw, dict) else {}
        result, missing = {}, []
        for offer in offers:
            agent = valid(raw.get(str(offer.pk)))
            if agent is None:
                missing.append(offer.pk)
            else:
                result[offer.pk] = agent
        if missing:
            return None, Response(
                {"detail": "Przypisz każdą ofertę do agenta.", "unassigned": missing},
                status=400,
            )
        return result, None
    return None, Response({"detail": "Nieprawidłowy sposób przypisania ofert."}, status=400)


def _execute_user_deletion(actor, user, assignments: dict[int, int]) -> int:
    """Przepisuje oferty i usuwa konto (jedna transakcja). Zwraca liczbę przepisanych ofert."""
    from apps.tenant.operations.notify import notify_user, write_audit

    offers = list(_agent_offers(user))
    candidates = {
        u.pk: u
        for u in User.objects.filter(is_active=True, deleted_at__isnull=True).exclude(
            pk=user.pk
        )
    }
    counts: dict[int, int] = {}
    with transaction.atomic():
        for offer in offers:
            new_agent = candidates.get(assignments.get(offer.pk))
            if new_agent is None:
                raise ValueError("offers_changed")
            write_audit(
                user=actor,
                event_type="reassign",
                entity_type="Property",
                entity_id=offer.pk,
                old_value={"agent_id": user.pk},
                new_value={"agent_id": new_agent.pk},
            )
            offer.agent = new_agent
            offer.save(update_fields=["agent"])
            counts[new_agent.pk] = counts.get(new_agent.pk, 0) + 1

        write_audit(
            user=actor,
            event_type="delete",
            entity_type="User",
            entity_id=user.pk,
            old_value={"email": user.email, "role": user.role},
        )
        user.deleted_at = timezone.now()
        user.is_active = False
        _release_identity(user)
        user.save(update_fields=["deleted_at", "is_active", "email", "username"])

    for agent_id, count in counts.items():
        notify_user(
            candidates[agent_id],
            title="Przejęte oferty",
            message=f"Przejmujesz {count} ofert po {_person_name(user)}.",
            type="system",
            link_url="/crm/properties",
        )
    return len(offers)


class TeamUserPhotoView(CrmAuthMixin, APIView):
    """POST multipart: upload avatara na S3 (admin: dowolny user; agent: tylko siebie)."""

    def post(self, request, pk):
        admin = user_is_admin(request.user)
        user = User.objects.filter(pk=pk, deleted_at__isnull=True).first()
        if not user:
            return Response({"detail": "Nie znaleziono użytkownika."}, status=404)
        locked = _superuser_locked(user)
        if locked:
            return locked
        if not admin and user.pk != request.user.pk:
            return Response(
                {"detail": "Możesz zmienić tylko własne zdjęcie."},
                status=status.HTTP_403_FORBIDDEN,
            )

        uploaded = request.FILES.get("file") or request.FILES.get("photo")
        if not uploaded:
            return Response({"detail": "Nie wybrano pliku."}, status=400)

        try:
            saved = save_upload(
                request,
                uploaded,
                folder=f"users/{pk}/avatar",
                kind="gallery",
            )
        except UploadValidationError as exc:
            return Response({"detail": str(exc)}, status=400)

        old = user.photo_url
        user.photo_url = saved["url"]
        user.save(update_fields=["photo_url"])
        if old and old != saved["url"]:
            delete_stored(old)

        return Response(_serialize_user(user, admin=admin))

    def delete(self, request, pk):
        admin = user_is_admin(request.user)
        user = User.objects.filter(pk=pk, deleted_at__isnull=True).first()
        if not user:
            return Response({"detail": "Nie znaleziono użytkownika."}, status=404)
        locked = _superuser_locked(user)
        if locked:
            return locked
        if not admin and user.pk != request.user.pk:
            return Response(
                {"detail": "Możesz usunąć tylko własne zdjęcie."},
                status=status.HTTP_403_FORBIDDEN,
            )
        old = user.photo_url
        user.photo_url = None
        user.save(update_fields=["photo_url"])
        if old:
            delete_stored(old)
        return Response(_serialize_user(user, admin=admin))


# Statystyki biura: wykresy widoczne tylko dla administratora
OFFICE_STAT_WIDGETS = (
    "office_properties",
    "office_leads",
    "office_activity",
    "office_contracts",
    "office_agents",
    "office_prices",
)

# Dozwolone id widżetów pulpitu (katalog FE)
DASHBOARD_WIDGET_IDS = frozenset(
    {
        "stats_kpis",
        "appointments_today",
        "open_tasks",
        "new_leads",
        "matches_summary",
        "quick_actions",
        "properties_status",
        "week_appointments",
        "market_prices",
        *OFFICE_STAT_WIDGETS,
    }
)

DASHBOARD_WIDGET_SIZES = frozenset(
    {"1x1", "1x2", "2x2", "2x3", "2x4", "4x2", "4x3", "4x4"}
)

DEFAULT_WIDGET_SIZES = {
    "stats_kpis": "4x2",
    "appointments_today": "2x3",
    "open_tasks": "2x3",
    "new_leads": "2x3",
    "matches_summary": "2x2",
    "quick_actions": "2x2",
    "properties_status": "2x3",
    "week_appointments": "4x3",
    "office_properties": "2x3",
    "office_leads": "2x3",
    "office_activity": "4x3",
    "office_contracts": "2x3",
    "office_agents": "2x3",
    "office_prices": "2x3",
    "market_prices": "2x3",
}

DEFAULT_DASHBOARD_LAYOUT = [
    {"id": "stats_kpis", "size": "4x2", "x": 0, "y": 0},
    {"id": "appointments_today", "size": "2x3", "x": 0, "y": 2},
    {"id": "open_tasks", "size": "2x3", "x": 2, "y": 2},
    {"id": "new_leads", "size": "2x3", "x": 0, "y": 5},
    {"id": "matches_summary", "size": "2x2", "x": 2, "y": 5},
]


def _clamp_int(value, default: int = 0, minimum: int = 0, maximum: int = 64) -> int:
    try:
        n = int(value)
    except (TypeError, ValueError):
        return default
    return max(minimum, min(maximum, n))


def _normalize_dashboard_layout(raw, admin: bool = True) -> list[dict]:
    if not isinstance(raw, list) or not raw:
        return [dict(x) for x in DEFAULT_DASHBOARD_LAYOUT]
    seen: set[str] = set()
    cleaned: list[dict] = []
    for item in raw:
        if isinstance(item, str):
            wid = item.strip()
            x = y = None
        elif isinstance(item, dict):
            wid = str(item.get("id") or "").strip()
            x = item.get("x")
            y = item.get("y")
        else:
            continue
        if wid not in DASHBOARD_WIDGET_IDS or wid in seen:
            continue
        if wid in OFFICE_STAT_WIDGETS and not admin:
            continue
        seen.add(wid)
        # Rozmiar jest stały per widżet — klient nie może go zmieniać
        cleaned.append(
            {
                "id": wid,
                "size": DEFAULT_WIDGET_SIZES.get(wid, "1x2"),
                "x": _clamp_int(x, 0, 0, 3),
                "y": _clamp_int(y, 0, 0, 64),
            }
        )
    return cleaned or [dict(x) for x in DEFAULT_DASHBOARD_LAYOUT]


class DashboardLayoutView(CrmAuthMixin, APIView):
    """GET/PUT preferencji widżetów pulpitu (id + rozmiar siatki)."""

    def get(self, request):
        layout = _normalize_dashboard_layout(
            getattr(request.user, "dashboard_layout", None), admin=user_is_admin(request.user)
        )
        return Response(
            {
                "widgets": layout,
                "available": sorted(
                    w for w in DASHBOARD_WIDGET_IDS if user_is_admin(request.user) or w not in OFFICE_STAT_WIDGETS
                ),
                "sizes": sorted(DASHBOARD_WIDGET_SIZES),
            }
        )

    def put(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        raw = data.get("widgets")
        if not isinstance(raw, list):
            return Response(
                {"detail": "Oczekiwano listy widgets."},
                status=400,
            )
        cleaned = _normalize_dashboard_layout(raw, admin=user_is_admin(request.user))
        request.user.dashboard_layout = cleaned
        request.user.save(update_fields=["dashboard_layout"])
        return Response(
            {
                "widgets": cleaned,
                "available": sorted(
                    w for w in DASHBOARD_WIDGET_IDS if user_is_admin(request.user) or w not in OFFICE_STAT_WIDGETS
                ),
                "sizes": sorted(DASHBOARD_WIDGET_SIZES),
            }
        )
