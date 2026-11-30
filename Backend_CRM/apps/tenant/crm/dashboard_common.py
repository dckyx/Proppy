"""Wspólne funkcje pomocnicze dla widoków pulpitu."""

from __future__ import annotations

from datetime import datetime, timedelta

from django.db.models import Q
from django.utils import timezone

from apps.tenant.properties.storage import resolve_media_url
from apps.tenant.users.models import User


def _period_bounds(period: str) -> tuple[datetime, datetime]:
    now = timezone.now()
    end = now
    if period == "month":
        start = now - timedelta(days=30)
    else:
        start = now - timedelta(days=7)
    return start, end


def _agent_qs():
    return User.objects.filter(
        deleted_at__isnull=True,
        is_active=True,
        is_superuser=False,  # operatorzy platformy nie są częścią zespołu biura
    ).filter(Q(role="user") | Q(role="admin"))


def _display_name(user: User) -> str:
    full = f"{user.first_name} {user.last_name}".strip()
    return full or user.email or user.username


def _photo(user: User) -> str | None:
    if not user.photo_url:
        return None
    return resolve_media_url(user.photo_url, private=True)
