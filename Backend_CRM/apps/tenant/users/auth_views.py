"""Logowanie CRM: JWT (SimpleJWT) — login, /me, wylogowanie."""

import secrets
import string

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.db import connection
from django.core.exceptions import ValidationError
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from Backend_CRM.ratelimit import too_many_requests
from Backend_CRM.turnstile import turnstile_failed

from . import mail
from .tokens import PasswordAwareJWTAuthentication as JWTAuthentication
from .tokens import tokens_for
from .platform_sync import SUPERUSER_USERNAME, is_platform_superuser
from .auth_serializers import (
    ChangePasswordSerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    UserSerializer,
)

User = get_user_model()


def _find_login_user(login: str):
    login = (login or "").strip()
    if not login:
        return None
    qs = User.objects.filter(deleted_at__isnull=True, is_active=True)
    user = qs.filter(email__iexact=login).first()
    if user:
        return user
    return qs.filter(username__iexact=login).first()


def _tokens_for(user):
    refresh = tokens_for(user)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
        "user": UserSerializer(user).data,
    }


class LoginView(APIView):
    """Logowanie z ochroną przed zgadywaniem haseł (limit nieudanych prób na login)."""

    authentication_classes = []
    permission_classes = []

    MAX_FAILURES = 8
    LOCK_SECONDS = 15 * 60
    BAD_CREDENTIALS = {"detail": "Nieprawidłowy e-mail lub hasło."}

    def _fail(self, key: str, failures: int):
        cache.set(key, failures + 1, self.LOCK_SECONDS)
        return Response(self.BAD_CREDENTIALS, status=status.HTTP_401_UNAUTHORIZED)

    def post(self, request):
        challenge = turnstile_failed(request)
        if challenge:
            return challenge
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        login = serializer.validated_data["email"]
        password = serializer.validated_data["password"]

        # Z BFF wszystkie żądania mają ten sam adres IP, więc limitujemy po loginie.
        key = f"login-fail:{login.strip().lower()}"
        failures = cache.get(key, 0)
        if failures >= self.MAX_FAILURES:
            return Response(
                {"detail": "Zbyt wiele nieudanych prób. Spróbuj ponownie za kilkanaście minut."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        found = _find_login_user(login)
        if found is None:
            return self._fail(key, failures)

        user = authenticate(
            request,
            username=found.get_username(),
            password=password,
        )
        if user is None:
            return self._fail(key, failures)
        cache.delete(key)

        if getattr(user, "deleted_at", None):
            return Response(
                {"detail": "Konto jest niedostępne."},
                status=status.HTTP_403_FORBIDDEN,
            )

        return Response(_tokens_for(user))


class PlatformEnterView(APIView):
    """Wymienia jednorazowy kod (wydany administratorowi platformy) na sesję operatora w tym biurze."""

    authentication_classes = []
    permission_classes = []

    def post(self, request):
        limited = too_many_requests(request, "pa-enter-redeem", limit=30, window=600)
        if limited:
            return limited
        code = str(request.data.get("code") or "")[:100]
        key = f"pa-enter:{code}"
        schema = cache.get(key) if code else None
        # Kod działa raz: usuwamy go przed wydaniem tokenów.
        if not schema or not cache.delete(key) or schema != connection.schema_name:
            return Response({"detail": "Link wygasł lub jest nieprawidłowy."}, status=status.HTTP_403_FORBIDDEN)
        user = User.objects.filter(username=SUPERUSER_USERNAME, is_superuser=True, is_active=True).first()
        if user is None:
            return Response({"detail": "Konto niedostępne."}, status=status.HTTP_403_FORBIDDEN)
        return Response(_tokens_for(user))


class MeView(APIView):
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if getattr(user, "deleted_at", None) or not user.is_active:
            return Response(
                {"detail": "Konto jest niedostępne."},
                status=status.HTTP_403_FORBIDDEN,
            )
        data = dict(UserSerializer(user).data)
        # Dane widoczne tylko dla właściciela konta (ekran „Mój profil”).
        data["personal_email"] = user.personal_email
        data["date_joined"] = user.date_joined
        data["is_owner"] = bool(user.is_owner)
        data["email_notify_appointments"] = user.email_notify_appointments
        data["email_notify_leads"] = user.email_notify_leads
        return Response(data)


class LogoutView(APIView):
    """Klient czyści ciasteczka; opcjonalnie blacklist tokenów refresh później."""

    authentication_classes = []
    permission_classes = []

    def post(self, request):
        return Response({"ok": True})


def _new_temp_password(length: int = 12) -> str:
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


class ChangePasswordView(APIView):
    """Zmiana hasła zalogowanego (także wymuszona po haśle tymczasowym)."""

    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if is_platform_superuser(request.user):
            return Response(
                {"detail": "Konto SUPERUSER jest tylko do odczytu - jego danych nie można zmieniać."},
                status=status.HTTP_403_FORBIDDEN,
            )
        ser = ChangePasswordSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        current = ser.validated_data["current_password"]
        new = ser.validated_data["new_password"]
        user = request.user

        # Po haśle tymczasowym użytkownik jest już zalogowany tym hasłem,
        # więc nie prosimy o nie ponownie - wystarczy nowe hasło.
        forced = bool(user.must_change_password)
        if not forced and not user.check_password(current):
            return Response(
                {"detail": "Obecne hasło jest nieprawidłowe."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if user.check_password(new):
            return Response(
                {"detail": "Nowe hasło musi różnić się od obecnego."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            validate_password(new, user=user)
        except ValidationError as exc:
            return Response(
                {"detail": " ".join(exc.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.set_password(new)
        user.must_change_password = False
        user.save(update_fields=["password", "must_change_password"])
        return Response(UserSerializer(user).data)


class ForgotPasswordView(APIView):
    """
    Przypomnienie hasła: nowe hasło tymczasowe trafia na prywatny adres
    użytkownika. Odpowiedź jest zawsze taka sama (bez zdradzania, czy konto
    istnieje), a kolejne prośby dla tego samego konta są wstrzymane na kilka minut.
    """

    authentication_classes = []
    permission_classes = []

    COOLDOWN_SECONDS = 10 * 60
    ATTEMPTS_PER_HOUR = 5

    def post(self, request):
        challenge = turnstile_failed(request)
        if challenge:
            return challenge
        ser = ForgotPasswordSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        login = ser.validated_data["login"]

        # Limit prób na login (z BFF wszystkie żądania mają ten sam adres IP)
        attempts_key = f"pwreset-login:{login.strip().lower()}"
        attempts = cache.get(attempts_key, 0)
        if attempts >= self.ATTEMPTS_PER_HOUR:
            return Response(
                {"detail": "Zbyt wiele prób. Spróbuj ponownie za godzinę."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        cache.set(attempts_key, attempts + 1, 3600)

        generic = Response(
            {
                "detail": (
                    "Jeśli konto istnieje i ma prywatny adres e-mail, wysłaliśmy "
                    "na niego nowe hasło tymczasowe."
                )
            }
        )

        user = _find_login_user(login)
        if user is None or not (user.personal_email or "").strip():
            return generic

        user_key = f"pwreset-user:{user.pk}"
        if cache.get(user_key):
            return generic
        cache.set(user_key, 1, self.COOLDOWN_SECONDS)

        password = _new_temp_password()
        user.set_password(password)
        user.must_change_password = True
        user.save(update_fields=["password", "must_change_password"])
        mail.send_password_reset(user, password, mail.login_url(request))
        return generic


class RequestPasswordChangeView(APIView):
    """
    Zmiana hasła z profilu: zalogowany użytkownik dostaje na prywatny e-mail
    nowe hasło tymczasowe i jest wylogowywany (klient czyści sesję).
    Gdy wiadomość nie wyjdzie, dotychczasowe hasło zostaje bez zmian.
    """

    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]

    COOLDOWN_SECONDS = 60

    def post(self, request):
        if is_platform_superuser(request.user):
            return Response(
                {"detail": "Konto SUPERUSER jest tylko do odczytu - jego danych nie można zmieniać."},
                status=status.HTTP_403_FORBIDDEN,
            )
        user = request.user
        if not (user.personal_email or "").strip():
            return Response(
                {
                    "detail": (
                        "Najpierw uzupełnij prywatny adres e-mail w profilu - "
                        "tam wyślemy nowe hasło."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        key = f"pwchange-user:{user.pk}"
        if cache.get(key):
            return Response(
                {"detail": "Hasło zostało przed chwilą wysłane. Poczekaj minutę."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        old_hash = user.password
        password = _new_temp_password()
        user.set_password(password)
        user.must_change_password = True
        user.save(update_fields=["password", "must_change_password"])

        if not mail.send_password_change(user, password, mail.login_url(request)):
            # Bez maila użytkownik nie pozna nowego hasła - cofamy zmianę.
            user.password = old_hash
            user.must_change_password = False
            user.save(update_fields=["password", "must_change_password"])
            return Response(
                {"detail": "Nie udało się wysłać wiadomości. Hasło nie zostało zmienione."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        cache.set(key, 1, self.COOLDOWN_SECONDS)
        return Response({"ok": True})
