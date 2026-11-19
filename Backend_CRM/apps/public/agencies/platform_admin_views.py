"""
API panelu administratora platformy (tylko schemat public; login + hasło oraz odcisk palca; jedno konto zakładane poleceniem na serwerze).

Logowanie - login/*; zarządzanie biurami, domenami i ustawieniami
ogólnymi - pozostałe trasy. Wszystkie trasy poza `login/*` wymagają ważnej sesji (patrz platform_auth.IsPlatformAdmin).
"""

from __future__ import annotations

import json
import logging
import secrets

from Backend_CRM.ratelimit import client_ip, too_many_requests
from django.conf import settings
from django.core.cache import cache
from django.contrib.auth.hashers import check_password, make_password
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from django_tenants.utils import schema_context
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes
from webauthn.helpers.structs import (
    AuthenticatorAttachment,
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from . import platform_auth as pa
from django.shortcuts import get_object_or_404

from apps.tenant.users.platform_sync import SUPERUSER_USERNAME
from .models import Agency, ContactRequest, Domain, PlatformAdmin, PlatformAuditLog, PlatformPasskey, PlatformSettings
from . import demo as demo_ops
from .provision import (
    login_url_for,
    normalize_domain,
    normalize_slug,
    provision_agency,
    validate_domain,
    validate_slug,
)

logger = logging.getLogger(__name__)

USER_HANDLE = b"platform-admin"
NO_ACCESS = Response({"detail": "Brak dostępu."}, status=status.HTTP_403_FORBIDDEN)


def _options_json(options) -> dict:
    return json.loads(options_to_json(options))


AUDIT_KEEP = 2000


def _audit(request, action: str, target: str = "", detail: str = "") -> None:
    """Zapisuje zdarzenie w dzienniku (best effort - awaria dziennika nie psuje operacji)."""
    try:
        log = PlatformAuditLog.objects.create(
            action=action, target=target[:255], detail=detail[:500], ip=client_ip(request) or None
        )
        if log.id % 100 == 0:  # co jakiś czas przycinamy do ostatnich wpisów
            old = PlatformAuditLog.objects.order_by("-id").values_list("id", flat=True)[AUDIT_KEEP : AUDIT_KEEP + 1]
            if old:
                PlatformAuditLog.objects.filter(id__lte=old[0]).delete()
    except Exception:
        logger.warning("Nie zapisano wpisu dziennika", exc_info=True)


class AdminView(APIView):
    """Baza widoków chronionych sesją administratora platformy."""

    authentication_classes: list = []
    permission_classes = [pa.IsPlatformAdmin]


# --- logowanie (hasło + odcisk palca); konto zakłada polecenie create_platform_admin --------------------

DUMMY_HASH = make_password("niewazne-haslo-wyrownanie-czasu")


def _registration_options(exclude_existing: bool):
    return generate_registration_options(
        rp_id=pa.rp_id(),
        rp_name="CRM - panel platformy",
        user_id=USER_HANDLE,
        user_name="platform-admin",
        user_display_name="Administrator platformy",
        exclude_credentials=[
            PublicKeyCredentialDescriptor(id=bytes(k.credential_id)) for k in PlatformPasskey.objects.all()
        ]
        if exclude_existing
        else [],
        authenticator_selection=AuthenticatorSelectionCriteria(
            authenticator_attachment=AuthenticatorAttachment.PLATFORM,  # czytnik w urządzeniu: Touch ID, Windows Hello
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.REQUIRED,  # wymagany odcisk palca / biometria
        ),
    )


def _verify_registration(request, challenge: bytes):
    return verify_registration_response(
        credential=request.data.get("credential") or {},
        expected_challenge=challenge,
        expected_rp_id=pa.rp_id(),
        expected_origin=pa.allowed_origins(),
        require_user_verification=True,
    )


def _save_passkey(verified, name: str) -> None:
    PlatformPasskey.objects.create(
        name=(name or "").strip()[:100] or "Odcisk palca",
        credential_id=verified.credential_id,
        public_key=verified.credential_public_key,
        sign_count=verified.sign_count,
    )


class RegisterOptionsView(AdminView):
    """Kolejny odcisk palca (np. drugie urządzenie) - tylko z aktywnej sesji."""

    def post(self, request):
        options = _registration_options(exclude_existing=True)
        return Response({"ticket": pa.store_challenge(options.challenge, "register"), "options": _options_json(options)})


class RegisterVerifyView(AdminView):
    def post(self, request):
        taken = pa.take_challenge(str(request.data.get("ticket") or ""), "register")
        if taken is None:
            return Response({"detail": "Sesja rejestracji wygasła. Spróbuj ponownie."}, status=400)
        try:
            verified = _verify_registration(request, taken[0])
        except Exception:
            logger.warning("Rejestracja odcisku palca odrzucona", exc_info=True)
            return Response({"detail": "Nie udało się zarejestrować odcisku palca."}, status=400)
        _save_passkey(verified, request.data.get("name"))
        _audit(request, "fingerprint_added", str(request.data.get("name") or "")[:100])
        return Response({"detail": "Odcisk palca został dodany."}, status=status.HTTP_201_CREATED)


class LoginStartView(APIView):
    """Krok 1: login i hasło. Dopiero po nich dostajemy wyzwanie na odcisk palca."""  # brak odcisku = rejestracja

    authentication_classes: list = []
    permission_classes: list = []

    def post(self, request):
        limited = too_many_requests(request, "pa-login", limit=300, window=600)  # tylko ochrona przed zalewaniem, bez blokady konta
        if limited:
            return limited
        username = str(request.data.get("username") or "").strip()[:60]
        password = str(request.data.get("password") or "")[:200]
        admin = PlatformAdmin.objects.filter(username__iexact=username).first()
        # Hasło sprawdzamy zawsze (także dla nieistniejącego loginu) - bez zdradzania czasem odpowiedzi.
        valid = check_password(password, admin.password_hash if admin else DUMMY_HASH)
        if not (admin and valid):
            _audit(request, "login_failed", username)
            return Response({"detail": "Nieprawidłowy login lub hasło."}, status=status.HTTP_401_UNAUTHORIZED)
        if not PlatformPasskey.objects.exists():
            # Pierwsze logowanie: urządzenie zapisuje odcisk palca (bez osobnego kreatora).
            reg = _registration_options(exclude_existing=False)
            ticket = pa.store_challenge(reg.challenge, "enroll", {"admin": admin.id})
            return Response({"enroll": True, "ticket": ticket, "options": _options_json(reg)})
        options = generate_authentication_options(
            rp_id=pa.rp_id(),
            allow_credentials=[
                PublicKeyCredentialDescriptor(id=bytes(k.credential_id)) for k in PlatformPasskey.objects.all()
            ],
            user_verification=UserVerificationRequirement.REQUIRED,
        )
        ticket = pa.store_challenge(options.challenge, "login", {"admin": admin.id})
        return Response({"ticket": ticket, "options": _options_json(options)})


class LoginEnrollView(APIView):
    """Dokończenie pierwszego logowania: zapis odcisku palca i start sesji."""

    authentication_classes: list = []
    permission_classes: list = []

    def post(self, request):
        limited = too_many_requests(request, "pa-enroll", limit=10, window=600)
        if limited:
            return limited
        taken = pa.take_challenge(str(request.data.get("ticket") or ""), "enroll")
        if taken is None or PlatformPasskey.objects.exists():
            return Response({"detail": "Nie udało się zalogować."}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            verified = _verify_registration(request, taken[0])
        except Exception:
            logger.warning("Rejestracja odcisku palca odrzucona", exc_info=True)
            return Response({"detail": "Nie udało się zarejestrować odcisku palca."}, status=400)
        _save_passkey(verified, request.data.get("name") or "Urządzenie")
        _audit(request, "login", "pierwsze logowanie, zapisano odcisk palca")
        token, ttl = pa.issue_session()
        return Response({"token": token, "expires_in": ttl})


class LoginVerifyView(APIView):
    """Krok 2: odcisk palca (podpis WebAuthn z wymaganą weryfikacją użytkownika)."""

    authentication_classes: list = []
    permission_classes: list = []

    def post(self, request):
        limited = too_many_requests(request, "pa-login-verify", limit=10, window=600)
        if limited:
            return limited
        fail = Response({"detail": "Nie udało się zalogować."}, status=status.HTTP_401_UNAUTHORIZED)
        taken = pa.take_challenge(str(request.data.get("ticket") or ""), "login")
        credential = request.data.get("credential")
        if taken is None or not isinstance(credential, dict):
            return fail
        challenge, _extra = taken
        try:
            passkey = PlatformPasskey.objects.get(credential_id=base64url_to_bytes(str(credential.get("id") or "")))
            verified = verify_authentication_response(
                credential=credential,
                expected_challenge=challenge,
                expected_rp_id=pa.rp_id(),
                expected_origin=pa.allowed_origins(),
                credential_public_key=bytes(passkey.public_key),
                credential_current_sign_count=passkey.sign_count,
                require_user_verification=True,
            )
        except Exception:
            logger.warning("Logowanie do panelu platformy odrzucone", exc_info=True)
            return fail
        passkey.sign_count = verified.new_sign_count
        passkey.last_used_at = timezone.now()
        passkey.save(update_fields=["sign_count", "last_used_at"])
        _audit(request, "login", passkey.name)
        token, ttl = pa.issue_session()
        return Response({"token": token, "expires_in": ttl})


class PasswordView(AdminView):
    """Zmiana hasła administratora (wymaga aktualnego hasła)."""

    def post(self, request):
        limited = too_many_requests(request, "pa-password", limit=10, window=900)
        if limited:
            return limited
        admin = PlatformAdmin.objects.first()
        current = str(request.data.get("current_password") or "")
        new = str(request.data.get("new_password") or "")
        if admin is None or not admin.check_password(current):
            return Response({"detail": "Aktualne hasło jest nieprawidłowe."}, status=400)
        err = pa.password_error(new)
        if err:
            return Response({"detail": err}, status=400)
        admin.set_password(new)
        admin.save(update_fields=["password_hash"])
        _audit(request, "password_changed")
        return Response({"detail": "Hasło zmienione."})


class LogoutView(AdminView):
    def post(self, request):
        pa.revoke_session(pa.bearer(request))
        _audit(request, "logout")
        return Response({"detail": "Wylogowano."})


class PasskeyListView(AdminView):
    def get(self, request):
        keys = PlatformPasskey.objects.order_by("created_at")
        return Response(
            [
                {
                    "id": k.id,
                    "name": k.name,
                    "created_at": k.created_at,
                    "last_used_at": k.last_used_at,
                }
                for k in keys
            ]
        )


class PasskeyDetailView(AdminView):
    def delete(self, request, pk: int):
        if PlatformPasskey.objects.count() <= 1:
            return Response({"detail": "Nie można usunąć ostatniego klucza."}, status=400)
        deleted, _ = PlatformPasskey.objects.filter(pk=pk).delete()
        _audit(request, "fingerprint_removed", str(pk))
        return Response(status=204 if deleted else 404)


# --- biura i domeny ---------------------------------------------------------

def _agency_state(agency: Agency) -> str:
    if agency.deleted_at:
        return "deleted"
    return "suspended" if agency.suspended_at else "active"


def _counts(agency: Agency) -> dict:
    """Liczba użytkowników i ofert w schemacie biura (błąd = brak danych, nie błąd panelu)."""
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
        "domains": [{"id": d.id, "domain": d.domain, "is_primary": d.is_primary} for d in ordered],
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
        """Usunięcie miękkie: dane zostają w bazie, biuro znika z sieci (można przywrócić)."""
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
        make_primary = bool(request.data.get("is_primary"))
        with transaction.atomic():
            if make_primary:
                Domain.objects.filter(tenant=agency).update(is_primary=False)
            Domain.objects.create(
                domain=host,
                tenant=agency,
                is_primary=make_primary or not Domain.objects.filter(tenant=agency).exists(),
            )
        _audit(request, "domain_added", agency.name, host)
        return Response(_one(agency), status=status.HTTP_201_CREATED)


class DomainDetailView(AdminView):
    def patch(self, request, pk: int, domain_id: int):
        domain = Domain.objects.filter(pk=domain_id, tenant_id=pk).first()
        if domain is None:
            return Response(status=404)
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


# --- ustawienia ogólne ------------------------------------------------------

SETTINGS_FIELDS = ("signups_enabled", "max_agencies", "support_email", "dns_target")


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
        cfg.save()
        _audit(request, "settings_changed")
        return Response(_settings_dict(cfg))


# --- dziennik zdarzeń i administratorzy biur ---------------------------------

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
    """Administratorzy biura (użytkownicy z rolą admin) - do odzyskiwania dostępu."""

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


class ResetAdminPasswordView(AdminView):
    """Nowe hasło tymczasowe dla administratora biura (wysyłka na jego prywatny e-mail)."""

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
    """Ukryte konto SUPERUSER w biurze (nie widać go w zespole, bez hasła, dane tylko do odczytu)."""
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
    """Jednorazowy link logujący administratora platformy do CRM wybranego biura."""

    def post(self, request, pk: int):
        agency = _tenant_agencies().filter(pk=pk, deleted_at__isnull=True).first()
        if agency is None:
            return Response(status=404)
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


class InquiryListView(AdminView):
    """Zapytania z formularza kontaktowego (po nich administrator zakłada biura)."""

    def get(self, request):
        return Response(
            [
                {
                    "id": r.id,
                    "name": r.name,
                    "agency_name": r.agency_name,
                    "email": r.email,
                    "phone": r.phone,
                    "message": r.message,
                    "handled": r.handled,
                    "created_at": r.created_at,
                }
                for r in ContactRequest.objects.all()[:300]
            ]
        )


class InquiryDetailView(AdminView):
    def patch(self, request, pk: int):
        row = get_object_or_404(ContactRequest, pk=pk)
        if "handled" in request.data:
            row.handled = bool(request.data["handled"])
            row.save(update_fields=["handled"])
        return Response({"id": row.id, "handled": row.handled})

    def delete(self, request, pk: int):
        get_object_or_404(ContactRequest, pk=pk).delete()
        return Response(status=204)


def _slug_from_name(name: str) -> str:
    """Adres techniczny z nazwy biura; przy zajętym dokłada numer."""
    import unicodedata

    ascii_name = unicodedata.normalize("NFKD", name.replace("ł", "l").replace("Ł", "L")).encode("ascii", "ignore").decode()
    base = normalize_slug(ascii_name) or "demo"
    for candidate in [base] + [f"{base[:44]}-{n}" for n in range(2, 50)]:
        if not validate_slug(candidate) and not Agency.objects.filter(schema_name=candidate).exists():
            return candidate
    raise ValueError("Nie udało się wygenerować adresu. Podaj go ręcznie.")


class DemoCreateView(AdminView):
    """POST - nowe biuro demonstracyjne z danymi testowymi i gotowymi danymi logowania."""

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        name = str(data.get("name") or "").strip()
        if not name:
            return Response({"detail": "Podaj nazwę biura demo."}, status=400)
        cfg = PlatformSettings.get()
        if cfg.max_agencies and _tenant_agencies().filter(deleted_at__isnull=True).count() >= cfg.max_agencies:
            return Response({"detail": f"Osiągnięto limit biur ({cfg.max_agencies})."}, status=400)
        try:
            slug = normalize_slug(str(data.get("slug") or "")) or _slug_from_name(name)
            err = validate_slug(slug)
            if err:
                return Response({"detail": err}, status=400)
            made = demo_ops.create_demo(name=name, slug=slug, custom_domain=str(data.get("custom_domain") or ""))
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)
        except Exception:
            logger.exception("Nie udało się utworzyć demo")
            return Response({"detail": "Nie udało się utworzyć demo."}, status=500)
        agency = made["agency"]
        _audit(request, "demo_created", agency.name)
        return Response(
            {
                "agency": _one(agency),
                "login_url": made["login_url"],
                "email": made["email"],
                "username": made["username"],
                "password": made["password"],
            },
            status=status.HTTP_201_CREATED,
        )


class DemoActionView(AdminView):
    """Akcje na biurze demo: reset-password | reseed | convert."""

    def post(self, request, pk: int, action: str):
        agency = _tenant_agencies().filter(pk=pk, deleted_at__isnull=True).first()
        if agency is None:
            return Response(status=404)
        if not agency.is_demo:
            return Response({"detail": "To biuro nie jest biurem demo."}, status=400)
        data = request.data if isinstance(request.data, dict) else {}
        try:
            if action == "reset-password":
                creds = demo_ops.reset_demo_password(agency)
                _audit(request, "demo_password_reset", agency.name)
                return Response({**creds, "login_url": login_url_for(_one(agency)["primary_domain"] or "")})
            if action == "reseed":
                demo_ops.reseed_demo(agency)
                _audit(request, "demo_reseeded", agency.name)
                return Response(_one(agency))
            if action == "convert":
                admin_email = str(data.get("admin_email") or "").strip().lower()
                creds = demo_ops.convert_demo(
                    agency,
                    admin_email=admin_email,
                    first_name=str(data.get("admin_first_name") or ""),
                    last_name=str(data.get("admin_last_name") or ""),
                    name=str(data.get("name") or ""),
                )
                row = _one(agency)
                login = login_url_for(row["primary_domain"] or "")
                mailed = _welcome_mail(name=agency.name, to=admin_email, login_url=login, password=creds["password"])
                _audit(request, "demo_converted", agency.name, admin_email)
                payload = {"agency": row, "login_url": login, "mailed": mailed}
                if not mailed:
                    payload["temp_password"] = creds["password"]
                return Response(payload)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)
        except Exception:
            logger.exception("Akcja demo %s nie powiodła się", action)
            return Response({"detail": "Operacja nie powiodła się."}, status=500)
        return Response(status=404)
