"""Uprawnienia CRM: zalogowany, który ustawił własne hasło."""

from rest_framework.permissions import IsAuthenticated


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
