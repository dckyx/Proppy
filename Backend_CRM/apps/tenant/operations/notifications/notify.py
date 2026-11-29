"""Pomocnicze: powiadomienia CRM + wpisy audytu."""

from __future__ import annotations

from decimal import Decimal
from typing import Any
from uuid import UUID

from django.contrib.auth import get_user_model
from django.utils import timezone

from apps.tenant.operations.models import AuditLog, Notification

User = get_user_model()


def write_audit(
    *,
    user,
    event_type: str,
    entity_type: str,
    entity_id: int,
    old_value: dict[str, Any] | None = None,
    new_value: dict[str, Any] | None = None,
) -> AuditLog:
    return AuditLog.objects.create(
        user=user if getattr(user, "is_authenticated", False) else None,
        event_type=event_type[:50],
        entity_type=entity_type[:100],
        entity_id=int(entity_id),
        old_value=old_value,
        new_value=new_value,
    )


def notify_user(
    user,
    *,
    title: str,
    message: str,
    type: str = "system",
    link_url: str = "",
) -> Notification | None:
    if user is None:
        return None
    return Notification.objects.create(
        user=user,
        title=title[:255],
        message=message,
        type=type[:50],
        link_url=(link_url or "")[:500],
    )


def notify_staff(
    *,
    title: str,
    message: str,
    type: str = "system",
    link_url: str = "",
    extra_user=None,
    email_kind: str | None = None,
    email_subject: str = "",
    email_message: str = "",
) -> int:
    """Powiadom adminów (+ opcjonalnie agenta oferty).

    Z `email_kind` (np. "leads") wysyła też e-mail tym, którzy go nie wyłączyli.
    """
    qs = User.objects.filter(
        deleted_at__isnull=True,
        is_active=True,
    ).filter(role="admin", is_superuser=False)
    recipients = {u.id: u for u in qs}
    if extra_user is not None and getattr(extra_user, "id", None):
        recipients[extra_user.id] = extra_user
    count = 0
    for user in recipients.values():
        notify_user(
            user,
            title=title,
            message=message,
            type=type,
            link_url=link_url,
        )
        if email_kind:
            from apps.tenant.operations.notifications.emails import agency_name, send_email

            send_email(
                user,
                email_kind,
                email_subject or title,
                f"{user.first_name or 'Cześć'},\n\n{email_message or message}\n\n"
                f"{agency_name()}\n",
            )
        count += 1
    return count


def mark_notification_read(notification: Notification) -> Notification:
    if not notification.is_read:
        notification.is_read = True
        notification.read_at = timezone.now()
        notification.save(update_fields=["is_read", "read_at"])
    return notification


def _json_safe(val: Any) -> Any:
    """Wartości pod JSONField (psycopg nie serializuje Decimal/UUID)."""
    if val is None or isinstance(val, (bool, int, float, str)):
        return val
    if isinstance(val, Decimal):
        return float(val)
    if isinstance(val, UUID):
        return str(val)
    if hasattr(val, "pk"):
        return val.pk
    if hasattr(val, "isoformat"):
        try:
            return val.isoformat()
        except Exception:  # noqa: BLE001
            return str(val)
    if isinstance(val, (list, tuple)):
        return [_json_safe(v) for v in val]
    if isinstance(val, dict):
        return {str(k): _json_safe(v) for k, v in val.items()}
    return str(val)


def snapshot_fields(instance, fields: list[str]) -> dict[str, Any]:
    data: dict[str, Any] = {}
    for name in fields:
        data[name] = _json_safe(getattr(instance, name, None))
    return data
