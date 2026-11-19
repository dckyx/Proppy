"""
Publiczne API platformy SaaS (schemat public): signup biura + lista agencji.
"""

from __future__ import annotations

import logging

from apps.public.agencies.models import Agency, ContactRequest, PlatformSettings
from apps.public.agencies.provision import normalize_slug, validate_slug
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.core.validators import validate_email
from Backend_CRM.ratelimit import too_many_requests
from Backend_CRM.turnstile import turnstile_failed
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)


class ContactRequestView(APIView):
    """POST - formularz kontaktowy ze strony platformy. Biura zakłada administrator, nie klient."""

    authentication_classes = []
    permission_classes = []

    def post(self, request):
        limited = too_many_requests(request, "contact", limit=5, window=3600)
        if limited:
            return limited
        data = request.data if hasattr(request.data, "get") else {}
        if str(data.get("website") or "").strip():  # pole-pułapka dla botów
            return Response({"ok": True}, status=201)
        challenge = turnstile_failed(request)
        if challenge:
            return challenge
        name = str(data.get("name") or "").strip()[:120]
        email = str(data.get("email") or "").strip()[:254]
        if not name:
            return Response({"detail": "Podaj imię i nazwisko."}, status=400)
        try:
            validate_email(email)
        except ValidationError:
            return Response({"detail": "Podaj poprawny adres e-mail."}, status=400)
        row = ContactRequest.objects.create(
            name=name,
            agency_name=str(data.get("agency_name") or "").strip()[:160],
            email=email,
            phone=str(data.get("phone") or "").strip()[:32],
            message=str(data.get("message") or "").strip()[:4000],
        )
        cfg = PlatformSettings.get()
        if cfg.support_email:
            try:
                send_mail(
                    f"Nowe zapytanie o biuro: {row.agency_name or row.name}",
                    f"{row.name} <{row.email}>\nTel.: {row.phone or '-'}\nBiuro: {row.agency_name or '-'}\n\n{row.message}",
                    settings.DEFAULT_FROM_EMAIL,
                    [cfg.support_email],
                )
            except Exception:  # noqa: BLE001 - zapytanie i tak jest zapisane w panelu
                logger.warning("Nie wysłano powiadomienia o zapytaniu", exc_info=True)
        return Response({"ok": True}, status=201)


class PlatformSlugAvailableView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        slug = normalize_slug(request.query_params.get("slug") or "")
        err = validate_slug(slug)
        if err:
            return Response({"slug": slug, "available": False, "detail": err})
        taken = Agency.objects.filter(schema_name=slug).exists()
        return Response({"slug": slug, "available": not taken})
