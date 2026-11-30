"""Zwalnianie i przywracanie e-maila oraz loginu przy usuwaniu konta."""

from __future__ import annotations

from django.contrib.auth import get_user_model

User = get_user_model()


_DELETED_PREFIX = "deleted+"


def _suggest_free_email(email: str) -> str:
    """Jak adres jest zajęty, dodaje numer: jan.kowalski@x.pl zamienia na jan.kowalski2@x.pl."""
    local, _, domain = email.partition("@")
    n = 2
    while User.objects.filter(email__iexact=f"{local}{n}@{domain}").exists():
        n += 1
    return f"{local}{n}@{domain}"


def _release_identity(user):
    """Zwalnia e-mail i login usuniętego konta, żeby dało się ich użyć ponownie."""
    if not user.email.startswith(_DELETED_PREFIX):
        user.email = f"{_DELETED_PREFIX}{user.pk}+{user.email}"[:254]
    if not user.username.startswith(_DELETED_PREFIX):
        user.username = f"{_DELETED_PREFIX}{user.pk}+{user.username}"[:150]


def _restore_identity(user):
    """Przywraca e-mail i login sprzed usunięcia."""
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
