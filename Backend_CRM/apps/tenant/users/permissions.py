"""Uprawnienia CRM w jednym miejscu: logowanie, role i bazowa klasa widoków."""

from rest_framework.permissions import IsAuthenticated
from apps.tenant.users.tokens import PasswordAwareJWTAuthentication


def user_is_admin(user) -> bool:
    """Administrator biura albo superużytkownik platformy."""
    return bool(
        getattr(user, "is_superuser", False) or getattr(user, "role", None) == "admin"
    )


def user_is_owner(user) -> bool:
    """Właściciel biura albo superużytkownik platformy."""
    return bool(getattr(user, "is_owner", False) or getattr(user, "is_superuser", False))


class IsAuthenticatedWithOwnPassword(IsAuthenticated):
    """Zalogowany użytkownik, który nie używa już hasła tymczasowego."""

    message = {
        "detail": "Ustaw własne hasło, aby korzystać z CRM.",
        "code": "password_change_required",
    }

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return not getattr(request.user, "must_change_password", False)


class CrmAuthMixin:
    """Bazowa klasa widoków panelu: JWT i użytkownik z własnym hasłem."""

    # token wydany przed zmianą hasła przestaje działać (patrz tokens.password_stamp)
    authentication_classes = [PasswordAwareJWTAuthentication]
    permission_classes = [IsAuthenticatedWithOwnPassword]
