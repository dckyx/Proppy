"""
Tokeny JWT powiązane z hasłem użytkownika.

Do tokenu trafia odcisk obecnego hasła (`pwd`). Po zmianie albo resecie hasła odcisk
się zmienia, więc wszystkie wcześniej wydane tokeny (access i refresh) przestają działać
- skradziony token nie przeżyje zmiany hasła.
"""

import hashlib
import hmac

from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed, InvalidToken
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

CLAIM = "pwd"


def password_stamp(user) -> str:
    """Skrót z hasha hasła (nie zdradza hasha, zmienia się razem z hasłem)."""
    digest = hmac.new(
        settings.SECRET_KEY.encode(), (user.password or "").encode(), hashlib.sha256
    )
    return digest.hexdigest()[:24]


def tokens_for(user) -> RefreshToken:
    refresh = RefreshToken.for_user(user)
    refresh[CLAIM] = password_stamp(user)
    return refresh


def _stamp_matches(token, user) -> bool:
    return hmac.compare_digest(str(token.get(CLAIM, "")), password_stamp(user))


class PasswordAwareJWTAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if not _stamp_matches(validated_token, user):
            raise AuthenticationFailed("Sesja wygasła - zaloguj się ponownie.", code="stale_token")
        if getattr(user, "deleted_at", None):
            raise AuthenticationFailed("Konto jest niedostępne.", code="user_deleted")
        return user


class PasswordAwareRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        try:
            token = RefreshToken(attrs["refresh"])
            user = get_user_model().objects.get(pk=token["user_id"])
        except Exception as exc:  # noqa: BLE001 - każdy błąd = nieważny token
            raise InvalidToken("Token jest nieprawidłowy.") from exc
        if not user.is_active or getattr(user, "deleted_at", None) or not _stamp_matches(token, user):
            raise InvalidToken("Sesja wygasła - zaloguj się ponownie.")
        return super().validate(attrs)

