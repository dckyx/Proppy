"""
Uprawnienia CRM w jednym miejscu: logowanie, role i bazowa klasa widoków.

Role: zwykły agent (`user`), administrator biura (`admin`), właściciel biura
(`is_owner`) i superużytkownik platformy. Widoki sprawdzają role przez
`user_is_admin` / `user_is_owner`, nie przez własne porównania.
"""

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
    """
    Zalogowany użytkownik, który nie korzysta już z hasła tymczasowego.

    Po logowaniu hasłem tymczasowym działa tylko zmiana hasła (/api/auth/...),
    a cały CRM zwraca 403 z kodem `password_change_required`.
    """

    message = {
        "detail": "Ustaw własne hasło, aby korzystać z CRM.",
        "code": "password_change_required",
    }

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return not getattr(request.user, "must_change_password", False)


class CrmAuthMixin:
    """Bazowa klasa widoków panelu: JWT + użytkownik z własnym hasłem."""

    # Token wydany przed zmianą hasła przestaje działać (patrz tokens.password_stamp).
    authentication_classes = [PasswordAwareJWTAuthentication]
    permission_classes = [IsAuthenticatedWithOwnPassword]
