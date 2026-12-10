"""Widoki panelu platformy dla biur: ich domeny, użytkownicy, ustawienia."""

from __future__ import annotations

from apps.public.agencies.domains import is_platform_host, verification_record, verify_domain
from apps.public.agencies.models import Agency, Domain, PlatformAuditLog, PlatformPasskey, PlatformSettings
from apps.public.agencies.provision import (
    login_url_for,
    normalize_domain,
    normalize_slug,
    provision_agency,
    validate_domain,
    validate_slug,
)
from django_tenants.utils import schema_context
import logging
import secrets

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response

from Backend_CRM.ratelimit import too_many_requests
from apps.public.agencies.platform_admin.base import AdminView, _audit
from apps.tenant.users.platform_sync import SUPERUSER_USERNAME

logger = logging.getLogger(__name__)
User = get_user_model()


def _agency_state(agency: Agency) -> str:
    if agency.deleted_at:
        return "deleted"
    return "suspended" if agency.suspended_at else "active"


def _counts(agency: Agency) -> dict:
    """Zlicza użytkowników i oferty w biurze."""
    from apps.tenant.properties.models import Property
    from django.contrib.auth import get_user_model

    try:
        with schema_context(agency.schema_name):
            return {
                "users": get_user_model().objects.count(),
                "properties": Property.objects.filter(deleted_at__isnull=True).count(),
            }
    except Exception:
        logger.warning("Brak statystyk biura %s", agency.schema_name, exc_info=True)
        return {"users": None, "properties": None}


def _domain_row(d: Domain) -> dict:
    custom = not is_platform_host(d.domain)
    return {
        "id": d.id,
        "domain": d.domain,
        "is_primary": d.is_primary,
        # domeny platformy są zawsze opublikowane, a domena klienta po potwierdzeniu rekordu TXT
        "verified": (not custom) or d.verified_at is not None,
        "verification": verification_record(d) if custom and d.verified_at is None else None,
    }


def _agency_row(agency: Agency, domains, *, with_counts: bool = True) -> dict:
    ordered = sorted(domains, key=lambda d: (not d.is_primary, d.domain))
    return {
        "id": agency.id,
        "name": agency.name,
        "schema_name": agency.schema_name,
        "email": agency.email or "",
        "phone": agency.phone or "",
        "nip": agency.nip or "",
        "state": _agency_state(agency),
        "is_demo": agency.is_demo,
        "created_on": agency.created_at.date().isoformat() if agency.created_at else None,
        "domains": [_domain_row(d) for d in ordered],
        "primary_domain": ordered[0].domain if ordered else None,
        "stats": _counts(agency) if with_counts else {},
    }


def _tenant_agencies():
    return Agency.objects.exclude(schema_name="public")


def _one(agency: Agency) -> dict:
    return _agency_row(agency, list(Domain.objects.filter(tenant=agency)))


class OverviewView(AdminView):
    def get(self, request):
        qs = _tenant_agencies()
        return Response(
            {
                "agencies": qs.filter(deleted_at__isnull=True, suspended_at__isnull=True).count(),
                "suspended": qs.filter(deleted_at__isnull=True, suspended_at__isnull=False).count(),
                "deleted": qs.filter(deleted_at__isnull=False).count(),
                "domains": Domain.objects.exclude(tenant__schema_name="public").count(),
                "passkeys": PlatformPasskey.objects.count(),
            }
        )


def _generated_password() -> str:
    return secrets.token_urlsafe(10)


def _welcome_mail(*, name: str, to: str, login_url: str, password: str) -> bool:
    body = (
        f"Cześć,\n\nbiuro {name} zostało założone na platformie CRM.\n\n"
        f"Adres logowania: {login_url}\n"
        f"Login: {to}\nHasło tymczasowe: {password}\n\n"
        "Po pierwszym zalogowaniu ustawisz własne hasło."
    )
    try:
        return bool(send_mail(f"Twoje biuro {name} jest gotowe", body, settings.DEFAULT_FROM_EMAIL, [to]))
    except Exception:
        logger.exception("Nie wysłano wiadomości powitalnej")
        return False


class AgencyListView(AdminView):
    def get(self, request):
        qs = _tenant_agencies().order_by("name")
        domains: dict[int, list] = {}
        for d in Domain.objects.exclude(tenant__schema_name="public"):
            domains.setdefault(d.tenant_id, []).append(d)
        rows = [_agency_row(a, domains.get(a.id, [])) for a in qs[:300]]
        return Response({"results": rows, "count": len(rows)})

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        cfg = PlatformSettings.get()
        if cfg.max_agencies and _tenant_agencies().filter(deleted_at__isnull=True).count() >= cfg.max_agencies:
            return Response({"detail": f"Osiągnięto limit biur ({cfg.max_agencies})."}, status=400)
        slug = normalize_slug(data.get("slug") or "")
        err = validate_slug(slug)
        if err:
            return Response({"detail": err}, status=400)
        admin_email = str(data.get("admin_email") or "").strip().lower()
        password = _generated_password()
        try:
            result = provision_agency(
                name=str(data.get("name") or ""),
                slug=slug,
                admin_email=admin_email,
                admin_password=password,
                admin_first_name=str(data.get("admin_first_name") or ""),
                admin_last_name=str(data.get("admin_last_name") or ""),
                email=admin_email,
                phone=str(data.get("phone") or ""),
                nip=str(data.get("nip") or ""),
                custom_domain=str(data.get("custom_domain") or ""),
                personal_email=admin_email,
                must_change_password=True,
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)
        except Exception:
            logger.exception("Nie udało się utworzyć biura")
            return Response({"detail": "Nie udało się utworzyć biura."}, status=500)
        mailed = _welcome_mail(
            name=result["agency"]["name"],
            to=admin_email,
            login_url=result["crm_login_hint"],
            password=password,
        )
        agency = Agency.objects.get(pk=result["agency"]["id"])
        _audit(request, "agency_created", agency.name, result["domain"])
        payload = {"agency": _one(agency), "login_url": result["crm_login_hint"], "mailed": mailed}
        if not mailed:  # jedyna okazja, żeby przekazać hasło dalej
            payload["temp_password"] = password
        return Response(payload, status=status.HTTP_201_CREATED)


class AgencyDetailView(AdminView):
    def _agency(self, pk: int):
        return _tenant_agencies().filter(pk=pk).first()

    def patch(self, request, pk: int):
        agency = self._agency(pk)
        if agency is None:
            return Response(status=404)
        data = request.data if isinstance(request.data, dict) else {}
        for field, limit in (("name", 255), ("email", 254), ("phone", 20), ("nip", 20)):
            if field in data:
                value = str(data[field] or "").strip()[:limit]
                if field == "name" and not value:
                    return Response({"detail": "Nazwa biura jest wymagana."}, status=400)
                setattr(agency, field, value or (None if field == "nip" else ""))
        if "suspended" in data:
            agency.suspended_at = timezone.now() if data["suspended"] else None
        agency.save()
        if "suspended" in data:
            _audit(request, "agency_suspended" if data["suspended"] else "agency_resumed", agency.name)
        else:
            _audit(request, "agency_updated", agency.name)
        return Response(_one(agency))

    def delete(self, request, pk: int):
        """Miękkie usunięcie biura. Dane zostają w bazie, a biuro znika z sieci."""
        agency = self._agency(pk)
        if agency is None:
            return Response(status=404)
        agency.deleted_at = timezone.now()
        agency.save(update_fields=["deleted_at"])
        _audit(request, "agency_deleted", agency.name)
        return Response(_one(agency))


class AgencyRestoreView(AdminView):
    def post(self, request, pk: int):
        agency = _tenant_agencies().filter(pk=pk).first()
        if agency is None:
            return Response(status=404)
        agency.deleted_at = None
        agency.save(update_fields=["deleted_at"])
        _audit(request, "agency_restored", agency.name)
        return Response(_one(agency))


class DomainListView(AdminView):
    def post(self, request, pk: int):
        agency = _tenant_agencies().filter(pk=pk).first()
        if agency is None:
            return Response(status=404)
        host = normalize_domain(str(request.data.get("domain") or ""))
        err = validate_domain(host)
        if err:
            return Response({"detail": err}, status=400)
        # główna może być tylko domena opublikowana, a nowa domena klienta czeka na potwierdzenie TXT
        make_primary = bool(request.data.get("is_primary")) and is_platform_host(host)
        with transaction.atomic():
            if make_primary:
                Domain.objects.filter(tenant=agency).update(is_primary=False)
            Domain.objects.create(
                domain=host,
                tenant=agency,
                is_primary=make_primary or not Domain.objects.filter(tenant=agency).exists(),
                verified_at=timezone.now() if is_platform_host(host) else None,
            )
        _audit(request, "domain_added", agency.name, host)
        return Response(_one(agency), status=status.HTTP_201_CREATED)


class DomainVerifyView(AdminView):
    """Sprawdza rekord TXT domeny klienta. Po potwierdzeniu strona zaczyna działać pod tą domeną."""

    def post(self, request, pk: int, domain_id: int):
        domain = Domain.objects.filter(pk=domain_id, tenant_id=pk).select_related("tenant").first()
        if domain is None:
            return Response(status=404)
        ok, message = verify_domain(domain)
        if not ok:
            return Response({"detail": message, "verification": verification_record(domain)}, status=400)
        _audit(request, "domain_verified", domain.tenant.name, domain.domain)
        return Response(_one(domain.tenant))


class DomainDetailView(AdminView):
    def patch(self, request, pk: int, domain_id: int):
        domain = Domain.objects.filter(pk=domain_id, tenant_id=pk).first()
        if domain is None:
            return Response(status=404)
        if not is_platform_host(domain.domain) and domain.verified_at is None:
            return Response(
                {"detail": "Najpierw potwierdź własność domeny (rekord TXT), potem ustaw ją jako główną."},
                status=400,
            )
        with transaction.atomic():
            Domain.objects.filter(tenant_id=pk).update(is_primary=False)
            domain.is_primary = True
            domain.save(update_fields=["is_primary"])
        _audit(request, "domain_primary", domain.tenant.name, domain.domain)
        return Response(_one(domain.tenant))

    def delete(self, request, pk: int, domain_id: int):
        domain = Domain.objects.filter(pk=domain_id, tenant_id=pk).first()
        if domain is None:
            return Response(status=404)
        others = Domain.objects.filter(tenant_id=pk).exclude(pk=domain_id)
        if not others.exists():
            return Response({"detail": "Biuro musi mieć co najmniej jedną domenę."}, status=400)
        with transaction.atomic():
            was_primary = domain.is_primary
            tenant = domain.tenant
            domain.delete()
            if was_primary:
                first = others.order_by("id").first()
                first.is_primary = True
                first.save(update_fields=["is_primary"])
        _audit(request, "domain_removed", tenant.name, domain.domain)
        return Response(_one(tenant))


SETTINGS_FIELDS = ("signups_enabled", "max_agencies", "support_email", "dns_target", "robots_txt_template")


def _settings_dict(cfg: PlatformSettings) -> dict:
    return {f: getattr(cfg, f) for f in SETTINGS_FIELDS}


class SettingsView(AdminView):
    def get(self, request):
        return Response(_settings_dict(PlatformSettings.get()))

    def put(self, request):
        cfg = PlatformSettings.get()
        data = request.data if isinstance(request.data, dict) else {}
        if "signups_enabled" in data:
            cfg.signups_enabled = bool(data["signups_enabled"])
        if "max_agencies" in data:
            try:
                cfg.max_agencies = max(0, min(int(data["max_agencies"]), 100000))
            except (TypeError, ValueError):
                return Response({"detail": "Limit biur musi być liczbą."}, status=400)
        if "support_email" in data:
            cfg.support_email = str(data["support_email"] or "").strip()[:254]
        if "dns_target" in data:
            cfg.dns_target = str(data["dns_target"] or "").strip()[:255]
        if "robots_txt_template" in data:
            template = str(data["robots_txt_template"] or "")
            if len(template) > 4000:
                return Response({"detail": "Szablon robots.txt może mieć najwyżej 4000 znaków."}, status=400)
            cfg.robots_txt_template = template
        cfg.save()
        _audit(request, "settings_changed")
        return Response(_settings_dict(cfg))


class AuditLogView(AdminView):
    def get(self, request):
        try:
            limit = max(1, min(int(request.query_params.get("limit", 200)), 500))
        except ValueError:
            limit = 200
        rows = PlatformAuditLog.objects.all()[:limit]
        return Response(
            [
                {"id": e.id, "action": e.action, "target": e.target, "detail": e.detail, "ip": e.ip, "created_at": e.created_at}
                for e in rows
            ]
        )


def _agency_admins(agency: Agency) -> list:
    from django.contrib.auth import get_user_model

    with schema_context(agency.schema_name):
        return list(get_user_model().objects.filter(role="admin", is_superuser=False).order_by("id"))


class AgencyAdminsView(AdminView):
    """Zwraca administratorów biura (użytkowników z rolą admin)."""

    def get(self, request, pk: int):
        agency = _tenant_agencies().filter(pk=pk).first()
        if agency is None:
            return Response(status=404)
        return Response(
            [
                {
                    "id": u.id,
                    "username": u.username,
                    "name": f"{u.first_name} {u.last_name}".strip(),
                    "email": u.email,
                    "has_private_email": bool(u.personal_email),
                    "active": u.is_active,
                    "last_login": u.last_login,
                }
                for u in _agency_admins(agency)
            ]
        )


def _user_row(u, offers: int = 0) -> dict:
    return {
        "id": u.id,
        "username": u.username,
        "name": f"{u.first_name} {u.last_name}".strip(),
        "email": u.email,
        "role": u.role,
        "is_owner": bool(u.is_owner),
        "active": u.is_active,
        "has_private_email": bool(u.personal_email),
        "last_login": u.last_login,
        "offers": offers,
    }


class AgencyUsersView(AdminView):
    """Zwraca wszystkich użytkowników biura. To tutaj superadmin nadaje uprawnienia admina."""

    def get(self, request, pk: int):
        agency = _tenant_agencies().filter(pk=pk).first()
        if agency is None:
            return Response(status=404)
        from django.contrib.auth import get_user_model

        from apps.tenant.users.user_deletion import _agent_offers

        with schema_context(agency.schema_name):
            users = get_user_model().objects.filter(
                is_superuser=False, deleted_at__isnull=True
            ).order_by("-is_owner", "role", "last_name", "id")
            return Response([_user_row(u, _agent_offers(u).count()) for u in users])


class AgencyUserDetailView(AdminView):
    def _load(self, pk: int, user_id: int):
        agency = _tenant_agencies().filter(pk=pk).first()
        return agency

    def patch(self, request, pk: int, user_id: int):
        """Zmienia rolę użytkownika (admin albo user)."""
        agency = self._load(pk, user_id)
        if agency is None:
            return Response(status=404)
        from django.contrib.auth import get_user_model

        from apps.tenant.users.team_views import ROLE_CHOICES

        role = str((request.data or {}).get("role") or "").strip()
        if role not in ROLE_CHOICES:
            return Response({"detail": "Nieprawidłowa rola."}, status=400)
        User = get_user_model()
        with schema_context(agency.schema_name):
            user = User.objects.filter(pk=user_id, is_superuser=False, deleted_at__isnull=True).first()
            if user is None:
                return Response(status=404)
            if role != "admin" and user.role == "admin":
                if user.is_owner:
                    return Response({"detail": "Właściciel biura musi pozostać administratorem."}, status=400)
                others = User.objects.filter(
                    role="admin", is_active=True, deleted_at__isnull=True, is_superuser=False
                ).exclude(pk=user.pk)
                if not others.exists():
                    return Response({"detail": "Nie można odebrać uprawnień ostatniemu administratorowi."}, status=400)
            old = user.role
            user.role = role
            user.save(update_fields=["role"])
            label = user.email
            row = _user_row(user)
        _audit(request, "user_role_change", agency.name, f"{label}: {old} -> {role}")
        return Response(row)

    def delete(self, request, pk: int, user_id: int):
        """Usuwa konto od razu, bez potwierdzenia mailem."""
        agency = self._load(pk, user_id)
        if agency is None:
            return Response(status=404)
        from django.contrib.auth import get_user_model

        from apps.tenant.users.user_deletion import (
            _execute_user_deletion,
            deletion_blocked,
            resolve_offer_assignments,
        )

        with schema_context(agency.schema_name):
            user = get_user_model().objects.filter(
                pk=user_id, is_superuser=False, deleted_at__isnull=True
            ).first()
            if user is None:
                return Response(status=404)
            blocked = deletion_blocked(user)
            if blocked:
                return blocked
            assignments, error = resolve_offer_assignments(user, request.data)
            if error:
                return error
            label = user.email
            try:
                moved = _execute_user_deletion(None, user, assignments)
            except ValueError:
                return Response({"detail": "Oferty użytkownika zmieniły się, spróbuj ponownie."}, status=409)
        _audit(request, "user_delete", agency.name, f"{label}, przepisanych ofert: {moved}")
        return Response({"deleted": True, "offers_moved": moved})


class ResetAdminPasswordView(AdminView):
    """Ustawia nowe hasło tymczasowe dla administratora biura."""

    def post(self, request, pk: int, user_id: int):
        agency = _tenant_agencies().filter(pk=pk).first()
        if agency is None:
            return Response(status=404)
        limited = too_many_requests(request, "pa-reset-admin", limit=30, window=3600)
        if limited:
            return limited
        from django.contrib.auth import get_user_model

        password = _generated_password()
        with schema_context(agency.schema_name):
            user = get_user_model().objects.filter(pk=user_id, role="admin", is_superuser=False).first()
            if user is None:
                return Response(status=404)
            user.set_password(password)
            user.must_change_password = True
            user.save(update_fields=["password", "must_change_password"])
            to = user.personal_email or ""
            name = user.first_name or user.username
        host = (Domain.objects.filter(tenant=agency, is_primary=True).first() or Domain.objects.filter(tenant=agency).first())
        mailed = False
        if to and host:
            body = (
                f"Cześć {name},\n\nadministrator platformy ustawił Ci nowe hasło tymczasowe do CRM biura {agency.name}.\n\n"
                f"Adres logowania: {login_url_for(host.domain)}\nHasło tymczasowe: {password}\n\n"
                "Po zalogowaniu ustawisz własne hasło."
            )
            try:
                mailed = bool(send_mail("Nowe hasło do CRM", body, settings.DEFAULT_FROM_EMAIL, [to]))
            except Exception:
                logger.exception("Nie wysłano wiadomości z nowym hasłem")
        _audit(request, "admin_password_reset", agency.name, user.username)
        payload = {"mailed": mailed}
        if not mailed:  # brak prywatnego maila albo błąd wysyłki - jedyna okazja, by przekazać hasło dalej
            payload["temp_password"] = password
        return Response(payload)


ENTER_TTL = 60  # sekundy ważności jednorazowego kodu wejścia do CRM biura


OPERATOR_USERNAME = SUPERUSER_USERNAME


def _operator_user(agency: Agency):
    """Ukryte konto SUPERUSER w biurze, którego nie widać w zespole."""
    from django.contrib.auth import get_user_model

    User = get_user_model()
    with schema_context(agency.schema_name):
        user = User.objects.filter(username__in=[OPERATOR_USERNAME, "platform-operator"]).first()
        if user is not None:
            user.username = OPERATOR_USERNAME
            user.email = "superuser@platform.invalid"
        if user is None:
            user = User(
                username=OPERATOR_USERNAME,
                email="superuser@platform.invalid",
            )
        user.first_name = "SUPERUSER"
        user.last_name = ""
        user.role = "admin"
        user.is_superuser = True  # ukrywa konto na listach zespołu
        user.is_staff = True
        user.is_active = True
        user.deleted_at = None
        user.must_change_password = False
        user.set_unusable_password()
        user.save()
        return user


class AgencyEnterView(AdminView):
    """Tworzy jednorazowy link, którym admin platformy loguje się do CRM wybranego biura."""

    def post(self, request, pk: int):
        agency = _tenant_agencies().filter(pk=pk, deleted_at__isnull=True).first()
        if agency is None:
            return Response(status=404)
        if agency.suspended_at:
            # zawieszone biuro i tak odrzuci wymianę kodu, więc nie wydajemy go na darmo
            return Response(
                {"detail": "Biuro jest zawieszone. Najpierw je wznów.", "code": "suspended"},
                status=409,
            )
        host = (
            Domain.objects.filter(tenant=agency, is_primary=True).first()
            or Domain.objects.filter(tenant=agency).first()
        )
        if host is None:
            return Response({"detail": "Biuro nie ma domeny."}, status=400)
        limited = too_many_requests(request, "pa-enter", limit=60, window=3600)
        if limited:
            return limited
        _operator_user(agency)
        code = secrets.token_urlsafe(32)
        cache.set(f"pa-enter:{code}", agency.schema_name, ENTER_TTL)
        _audit(request, "agency_entered", agency.name)
        base = login_url_for(host.domain).removesuffix("/login")
        return Response({"url": f"{base}/enter?code={code}"})
