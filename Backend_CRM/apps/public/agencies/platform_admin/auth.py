"""Panel platformy: logowanie (hasło + odcisk palca), hasło i zarządzanie kluczami."""

from __future__ import annotations

from . import credentials as pa
from . import lockout
from apps.public.agencies.models import PlatformAdmin, PlatformPasskey
import json
import logging

from django.contrib.auth.hashers import check_password, make_password
from django.utils import timezone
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

from Backend_CRM.ratelimit import too_many_requests
from apps.public.agencies.platform_admin.base import AdminView, _audit

logger = logging.getLogger(__name__)


USER_HANDLE = b"platform-admin"


def _options_json(options) -> dict:
    return json.loads(options_to_json(options))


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
        limited = too_many_requests(request, "pa-login", limit=300, window=600)  # ochrona przed zalewaniem
        if limited:
            return limited
        username = str(request.data.get("username") or "").strip()[:60]
        password = str(request.data.get("password") or "")[:200]
        # Po 3 nieudanych próbach dostęp jest zablokowany na 15 minut (także z poprawnym hasłem).
        locked = lockout.locked_response(request, username)
        if locked:
            _audit(request, "login_blocked", username)
            return locked
        admin = PlatformAdmin.objects.filter(username__iexact=username).first()
        # Hasło sprawdzamy zawsze (także dla nieistniejącego loginu) - bez zdradzania czasem odpowiedzi.
        valid = check_password(password, admin.password_hash if admin else DUMMY_HASH)
        if not (admin and valid):
            _audit(request, "login_failed", username)
            left = lockout.register_failure(request, username)
            if left == 0:
                _audit(request, "login_locked", username, "3 nieudane próby, blokada na 15 minut")
                return lockout.locked_response(request, username)
            return Response(
                {"detail": f"Nieprawidłowy login lub hasło. Pozostałe próby: {left}."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        lockout.reset(request, username)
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
        locked = lockout.locked_response(request)
        if locked:
            return locked
        fail = Response({"detail": "Nie udało się zalogować."}, status=status.HTTP_401_UNAUTHORIZED)
        taken = pa.take_challenge(str(request.data.get("ticket") or ""), "login")
        credential = request.data.get("credential")
        if taken is None or not isinstance(credential, dict):
            lockout.register_failure(request)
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
            lockout.register_failure(request)
            return fail
        passkey.sign_count = verified.new_sign_count
        passkey.last_used_at = timezone.now()
        passkey.save(update_fields=["sign_count", "last_used_at"])
        lockout.reset(request)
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
