"""Spotkania, oględziny i kalendarz (eksport .ics, subskrypcja)."""

from __future__ import annotations

from datetime import datetime
import logging

from django.contrib.auth import get_user_model
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.pipeline_serializers import (
    AppointmentSerializer,
    PropertyViewingSerializer,
)
from apps.tenant.crm.models import Appointment, PropertyViewing
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin

logger = logging.getLogger(__name__)
User = get_user_model()


def _parse_dt(value):
    if not value:
        return None
    if isinstance(value, datetime):
        return value
    dt = parse_datetime(str(value))
    if dt is None:
        try:
            dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except ValueError:
            return None
    return dt


def appointment_queryset():
    return (
        Appointment.objects.select_related(
            "agent", "client", "property", "property__location", "viewing"
        )
        .prefetch_related("attendees")
        .order_by("start_time", "id")
    )


def _visible_appointments(request, qs, *, own_only: bool = False):
    """Admin widzi wszystko; agent swoje oraz te, na które został zaproszony.

    `own_only` (zmiana, usunięcie, wysyłka do klienta): zaproszony agent może
    spotkanie oglądać, ale nie zmieniać go.
    """
    # Terminów innych agentów nie zmienia nikt, także admin: zapis tylko na własnych.
    if own_only:
        return qs.filter(agent=request.user)
    if user_is_admin(request.user):
        return qs
    return qs.filter(Q(agent=request.user) | Q(attendees=request.user)).distinct()


def viewing_queryset():
    return PropertyViewing.objects.select_related(
        "agent", "client", "property", "appointment"
    ).order_by("-viewing_date", "-id")


def _notify_appointment(appt, kind: str, actor, only=None) -> None:
    """E-mail + dzwonek dla agentów spotkania; błąd poczty nie psuje zapisu."""
    try:
        from apps.tenant.operations.notifications.appointments import notify_appointment

        notify_appointment(appt, kind, actor=actor, only=only)
    except Exception:  # noqa: BLE001
        logger.warning("Powiadomienie o spotkaniu nie poszło", exc_info=True)


def _truthy(value) -> bool:
    return value is True or str(value).lower() in {"1", "true", "yes", "on"}


def _email_client(request, appt, kind: str) -> bool:
    from apps.tenant.operations.notifications.client_mail import send_client_email, site_base_url

    return send_client_email(appt, kind, site_base_url(request))


class AppointmentNotifyClientView(CrmAuthMixin, APIView):
    """Wysyła (lub ponawia) e-mail do klienta o terminie spotkania."""

    def post(self, request, pk):
        qs = _visible_appointments(
            request, appointment_queryset().filter(pk=pk), own_only=True
        )
        appt = qs.first()
        if not appt:
            return Response({"detail": "Nie znaleziono spotkania."}, status=404)
        if appt.meeting_type == "acquisition" or appt.client is None:
            return Response(
                {"detail": "Do tego spotkania nie wysyła się wiadomości do klienta."},
                status=400,
            )
        if not (appt.client.email or "").strip():
            return Response(
                {"detail": "Klient nie ma wpisanego adresu e-mail."}, status=400
            )
        if not _email_client(request, appt, "created"):
            return Response(
                {"detail": "Nie udało się wysłać wiadomości. Spróbuj ponownie."},
                status=502,
            )
        appt = appointment_queryset().get(pk=appt.pk)
        return Response(AppointmentSerializer(appt).data)


class AppointmentIcsView(CrmAuthMixin, APIView):
    """Plik .ics spotkania (Apple Calendar, Windows/Outlook, Android)."""

    def get(self, request, pk):
        qs = _visible_appointments(request, appointment_queryset().filter(pk=pk))
        appt = qs.first()
        if not appt:
            return Response({"detail": "Nie znaleziono spotkania."}, status=404)
        from django.http import HttpResponse

        from apps.tenant.crm.calendar_ics import build_ics

        resp = HttpResponse(
            build_ics(appt), content_type="text/calendar; charset=utf-8"
        )
        resp["Content-Disposition"] = f'attachment; filename="spotkanie-{appt.pk}.ics"'
        return resp


def _calendar_scope(request, qs):
    """
    Kalendarz wybranego agenta (`?agent=<id>`) albo całego zespołu (`?agent=all`, admin).
    Podgląd cudzego kalendarza jest tylko do odczytu: zmieniać można własne spotkania
    (admin wszystkie). Bez parametru zostaje dotychczasowa widoczność.
    """
    agent = (request.query_params.get("agent") or "").strip()
    if agent == "all" and user_is_admin(request.user):
        return qs
    if agent.isdigit():
        # Zwykły agent nie ma wglądu w kalendarz właściciela biura.
        if not user_is_admin(request.user) and int(agent) != request.user.pk:
            owner = User.objects.filter(pk=int(agent)).first()
            if owner is not None and (owner.is_owner or owner.is_superuser):
                return qs.none()
        return qs.filter(Q(agent_id=int(agent)) | Q(attendees__id=int(agent))).distinct()
    return _visible_appointments(request, qs)


def ensure_calendar_token(user) -> str:
    import secrets

    if not user.calendar_token:
        user.calendar_token = secrets.token_urlsafe(32)
        user.save(update_fields=["calendar_token"])
    return user.calendar_token


class CalendarFeedInfoView(CrmAuthMixin, APIView):
    """Adres subskrypcji kalendarza zalogowanego użytkownika (GET) i jego odnowienie (POST)."""

    def get(self, request):
        return Response({"path": f"/api/calendar/feed/{ensure_calendar_token(request.user)}.ics"})

    def post(self, request):
        import secrets

        request.user.calendar_token = secrets.token_urlsafe(32)
        request.user.save(update_fields=["calendar_token"])
        return Response({"path": f"/api/calendar/feed/{request.user.calendar_token}.ics"})


class CalendarExportView(CrmAuthMixin, APIView):
    """Plik .ics z kalendarza wybranego agenta (cały kalendarz, bez zakresu dat)."""

    def get(self, request):
        from django.http import HttpResponse

        from apps.tenant.crm.calendar_ics import build_calendar

        qs = _calendar_scope(request, appointment_queryset()).exclude(status="cancelled")
        resp = HttpResponse(
            build_calendar(list(qs.order_by("start_time")[:2000]), name="Kalendarz CRM"),
            content_type="text/calendar; charset=utf-8",
        )
        resp["Content-Disposition"] = 'attachment; filename="kalendarz.ics"'
        return resp


class AppointmentListCreateView(CrmAuthMixin, APIView):
    def get(self, request):
        qs = _calendar_scope(request, appointment_queryset())

        status_filter = (request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)

        client_id = request.query_params.get("client")
        if client_id:
            qs = qs.filter(client_id=client_id)
        property_id = request.query_params.get("property")
        if property_id:
            qs = qs.filter(property_id=property_id)

        from_dt = _parse_dt(request.query_params.get("from"))
        to_dt = _parse_dt(request.query_params.get("to"))
        if from_dt:
            qs = qs.filter(end_time__gte=from_dt)
        if to_dt:
            qs = qs.filter(start_time__lte=to_dt)

        rows = list(qs[:500])
        return Response(
            {
                "results": AppointmentSerializer(rows, many=True).data,
                "count": len(rows),
            }
        )

    def post(self, request):
        serializer = AppointmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("agent") is None:
            serializer.validated_data["agent"] = request.user
        elif serializer.validated_data["agent"] != request.user:
            return Response(
                {"detail": "Nie możesz tworzyć spotkań w kalendarzu innego agenta."},
                status=status.HTTP_403_FORBIDDEN,
            )
        appt = serializer.save()
        appt = appointment_queryset().get(pk=appt.pk)
        _notify_appointment(appt, "created", request.user)
        client_sent = None
        if _truthy(request.data.get("notify_client")):
            client_sent = _email_client(request, appt, "created")
            appt = appointment_queryset().get(pk=appt.pk)
        data = dict(AppointmentSerializer(appt).data)
        data["client_email_sent"] = client_sent
        return Response(data, status=status.HTTP_201_CREATED)


class AppointmentDetailView(CrmAuthMixin, APIView):
    def _get(self, request, pk, *, write: bool = True):
        qs = _visible_appointments(
            request, appointment_queryset().filter(pk=pk), own_only=write
        )
        return qs.first()

    def get(self, request, pk):
        appt = self._get(request, pk, write=False)
        if not appt:
            return Response({"detail": "Nie znaleziono spotkania."}, status=404)
        return Response(AppointmentSerializer(appt).data)

    def patch(self, request, pk):
        appt = self._get(request, pk)
        if not appt:
            return Response({"detail": "Nie znaleziono spotkania."}, status=404)
        new_agent = request.data.get("agent")
        if new_agent not in (None, "") and str(new_agent) != str(appt.agent_id):
            return Response(
                {"detail": "Nie można przenosić spotkania do kalendarza innego agenta."},
                status=status.HTTP_403_FORBIDDEN,
            )
        old_start = appt.start_time
        old_attendees = {u.pk for u in appt.attendees.all()}
        serializer = AppointmentSerializer(appt, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        appt = appointment_queryset().get(pk=appt.pk)
        added = {u.pk for u in appt.attendees.all()} - old_attendees
        if added and appt.status == "scheduled":
            _notify_appointment(appt, "created", request.user, only=added)
        if appt.start_time != old_start:
            # Nowy termin = nowe przypomnienie godzinę przed
            appt.reminder_sent_at = None
            appt.save(update_fields=["reminder_sent_at"])
            if appt.status == "scheduled":
                _notify_appointment(appt, "updated", request.user)
                # Klient, który już dostał e-mail, dostaje też informację o nowym terminie
                if appt.client_notified_at:
                    _email_client(request, appt, "updated")
                    appt = appointment_queryset().get(pk=appt.pk)
        return Response(AppointmentSerializer(appt).data)

    def delete(self, request, pk):
        appt = self._get(request, pk)
        if not appt:
            return Response({"detail": "Nie znaleziono spotkania."}, status=404)
        appt.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ViewingListCreateView(CrmAuthMixin, APIView):
    def get(self, request):
        qs = viewing_queryset()
        if not user_is_admin(request.user):
            qs = qs.filter(agent=request.user)

        status_filter = (request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)
        client_id = request.query_params.get("client")
        if client_id:
            qs = qs.filter(client_id=client_id)
        property_id = request.query_params.get("property")
        if property_id:
            qs = qs.filter(property_id=property_id)

        rows = list(qs[:300])
        return Response(
            {
                "results": PropertyViewingSerializer(rows, many=True).data,
                "count": len(rows),
            }
        )

    def post(self, request):
        serializer = PropertyViewingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("agent") is None:
            serializer.validated_data["agent"] = request.user
        viewing = serializer.save()
        return Response(
            PropertyViewingSerializer(viewing_queryset().get(pk=viewing.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class ViewingDetailView(CrmAuthMixin, APIView):
    def _get(self, request, pk):
        qs = viewing_queryset().filter(pk=pk)
        if not user_is_admin(request.user):
            qs = qs.filter(agent=request.user)
        return qs.first()

    def get(self, request, pk):
        viewing = self._get(request, pk)
        if not viewing:
            return Response({"detail": "Nie znaleziono oględzin."}, status=404)
        return Response(PropertyViewingSerializer(viewing).data)

    def patch(self, request, pk):
        viewing = self._get(request, pk)
        if not viewing:
            return Response({"detail": "Nie znaleziono oględzin."}, status=404)
        serializer = PropertyViewingSerializer(
            viewing, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            PropertyViewingSerializer(viewing_queryset().get(pk=viewing.pk)).data
        )

    def delete(self, request, pk):
        viewing = self._get(request, pk)
        if not viewing:
            return Response({"detail": "Nie znaleziono oględzin."}, status=404)
        if viewing.appointment_id:
            viewing.appointment.delete()  # kaskadowo usuwa też oględziny
        else:
            viewing.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CalendarFeedView(APIView):
    """
    Publiczna subskrypcja kalendarza (Apple / Google / Outlook) chroniona sekretem w adresie.
    Zawiera spotkania użytkownika z ostatnich 60 dni i na rok do przodu.
    """

    authentication_classes: list = []
    permission_classes: list = []

    def get(self, request, token):
        from datetime import timedelta

        from django.http import HttpResponse

        from apps.tenant.crm.calendar_ics import build_calendar

        user = (
            User.objects.filter(
                calendar_token=token, is_active=True, deleted_at__isnull=True
            ).first()
            if len(token) >= 20
            else None
        )
        if user is None:
            return Response({"detail": "Nie znaleziono kalendarza."}, status=404)
        now = timezone.now()
        qs = (
            appointment_queryset()
            .filter(Q(agent=user) | Q(attendees=user))
            .filter(start_time__gte=now - timedelta(days=60), start_time__lte=now + timedelta(days=365))
            .exclude(status="cancelled")
            .distinct()
            .order_by("start_time")
        )
        name = f"Proppy CRM: {user.first_name} {user.last_name}".strip()
        resp = HttpResponse(
            build_calendar(list(qs[:2000]), name=name),
            content_type="text/calendar; charset=utf-8",
        )
        resp["Cache-Control"] = "private, max-age=300"
        return resp
