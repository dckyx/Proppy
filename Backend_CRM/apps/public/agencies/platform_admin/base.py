"""Wspólne rzeczy panelu platformy: bazowy widok z kontrolą dostępu i dziennik zdarzeń."""

from __future__ import annotations

from . import credentials as pa
from apps.public.agencies.models import PlatformAuditLog
import logging

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from Backend_CRM.ratelimit import client_ip

logger = logging.getLogger(__name__)


NO_ACCESS = Response({"detail": "Brak dostępu."}, status=status.HTTP_403_FORBIDDEN)


AUDIT_KEEP = 2000


def _audit(request, action: str, target: str = "", detail: str = "") -> None:
    """Zapisuje zdarzenie w dzienniku. Jeśli się nie uda, operacja i tak przechodzi dalej."""
    try:
        log = PlatformAuditLog.objects.create(
            action=action, target=target[:255], detail=detail[:500], ip=client_ip(request) or None
        )
        if log.id % 100 == 0:  # co jakiś czas przycinamy do ostatnich wpisów
            old = PlatformAuditLog.objects.order_by("-id").values_list("id", flat=True)[AUDIT_KEEP : AUDIT_KEEP + 1]
            if old:
                PlatformAuditLog.objects.filter(id__lte=old[0]).delete()
    except Exception:
        logger.warning("Nie zapisano wpisu dziennika", exc_info=True)


class AdminView(APIView):
    """Bazowy widok dla wszystkich widoków, które wymagają sesji administratora platformy."""

    authentication_classes: list = []
    permission_classes = [pa.IsPlatformAdmin]
