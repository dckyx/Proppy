"""Zwalnianie i przywracanie adresu e-mail oraz loginu przy usuwaniu konta (miękkie usunięcie)."""

from __future__ import annotations

from django.contrib.auth import get_user_model

User = get_user_model()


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
