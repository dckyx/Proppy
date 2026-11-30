"""Pulpit: grafik tygodnia i godziny pracy agentów."""

from __future__ import annotations

from datetime import datetime, time, timedelta

from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.dashboard_common import _agent_qs, _display_name, _photo
from apps.tenant.crm.models import AgentWorkSlot, Appointment
from apps.tenant.users.models import User
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin


def _default_slots_for(agent_id: int) -> list[dict]:
    """Domyślne godziny pracy (pon-pt 9:00-17:00), gdy agent nie ma zapisanych godzin."""
    out = []
    for weekday in range(5):
        out.append(
            {
                "id": None,
                "agent_id": agent_id,
                "weekday": weekday,
                "start_time": "09:00",
                "end_time": "17:00",
                "is_duty": False,
                "label": "",
                "is_default": True,
            }
        )
    return out


class DashboardScheduleView(CrmAuthMixin, APIView):
    """Grafik agentów: godziny pracy, dyżury i spotkania w podanym zakresie dat."""

    def get(self, request):
        admin = user_is_admin(request.user)
        now = timezone.localdate()
        # domyślnie bieżący tydzień (pon-niedz)
        monday = now - timedelta(days=now.weekday())
        sunday = monday + timedelta(days=6)

        from_raw = request.query_params.get("from")
        to_raw = request.query_params.get("to")
        try:
            if from_raw:
                monday = datetime.fromisoformat(from_raw[:10]).date()
            if to_raw:
                sunday = datetime.fromisoformat(to_raw[:10]).date()
        except ValueError:
            pass
        if sunday < monday:
            sunday = monday + timedelta(days=6)

        start_dt = timezone.make_aware(datetime.combine(monday, time.min))
        end_dt = timezone.make_aware(datetime.combine(sunday, time.max))

        agents_qs = _agent_qs().order_by("first_name", "last_name")
        if not admin:
            agents_qs = agents_qs.filter(id=request.user.id)
        agents = list(agents_qs)
        agent_ids = [a.id for a in agents]

        slots_by_agent: dict[int, list] = {aid: [] for aid in agent_ids}
        for slot in AgentWorkSlot.objects.filter(agent_id__in=agent_ids):
            slots_by_agent[slot.agent_id].append(
                {
                    "id": slot.id,
                    "agent_id": slot.agent_id,
                    "weekday": slot.weekday,
                    "start_time": slot.start_time.strftime("%H:%M"),
                    "end_time": slot.end_time.strftime("%H:%M"),
                    "is_duty": slot.is_duty,
                    "label": slot.label,
                    "is_default": False,
                }
            )

        appts = (
            Appointment.objects.filter(
                agent_id__in=agent_ids,
                start_time__gte=start_dt,
                start_time__lte=end_dt,
            )
            .exclude(status="cancelled")
            .select_related("client", "property")
            .order_by("start_time")
        )
        appts_by_agent: dict[int, list] = {aid: [] for aid in agent_ids}
        for a in appts:
            client_name = ""
            if a.client_id:
                client_name = f"{a.client.first_name} {a.client.last_name}".strip()
            appts_by_agent[a.agent_id].append(
                {
                    "id": a.id,
                    "start_time": a.start_time.isoformat(),
                    "end_time": a.end_time.isoformat(),
                    "meeting_type": a.meeting_type,
                    "status": a.status,
                    "client_name": client_name,
                    "property_title": a.property.title if a.property_id else "",
                }
            )

        rows = []
        for agent in agents:
            slots = slots_by_agent.get(agent.id) or []
            rows.append(
                {
                    "agent_id": agent.id,
                    "name": _display_name(agent),
                    "photo_url": _photo(agent),
                    "role": agent.role,
                    "work_slots": slots if slots else _default_slots_for(agent.id),
                    "appointments": appts_by_agent.get(agent.id, []),
                }
            )

        return Response(
            {
                "from": monday.isoformat(),
                "to": sunday.isoformat(),
                "scope": "office" if admin else "mine",
                "agents": rows,
            }
        )


class AgentWorkSlotListView(CrmAuthMixin, APIView):
    """GET i PUT godzin pracy: admin może dla dowolnego agenta, a agent tylko dla siebie."""

    def get(self, request, pk: int):
        if not user_is_admin(request.user) and request.user.id != pk:
            return Response({"detail": "Brak dostępu."}, status=403)
        try:
            agent = User.objects.get(pk=pk, deleted_at__isnull=True)
        except User.DoesNotExist:
            return Response({"detail": "Nie znaleziono."}, status=404)
        slots = list(AgentWorkSlot.objects.filter(agent=agent))
        if not slots:
            return Response(
                {"agent_id": pk, "slots": _default_slots_for(pk), "using_defaults": True}
            )
        return Response(
            {
                "agent_id": pk,
                "using_defaults": False,
                "slots": [
                    {
                        "id": s.id,
                        "agent_id": s.agent_id,
                        "weekday": s.weekday,
                        "start_time": s.start_time.strftime("%H:%M"),
                        "end_time": s.end_time.strftime("%H:%M"),
                        "is_duty": s.is_duty,
                        "label": s.label,
                        "is_default": False,
                    }
                    for s in slots
                ],
            }
        )

    def put(self, request, pk: int):
        if not user_is_admin(request.user) and request.user.id != pk:
            return Response({"detail": "Brak dostępu."}, status=403)
        try:
            agent = User.objects.get(pk=pk, deleted_at__isnull=True)
        except User.DoesNotExist:
            return Response({"detail": "Nie znaleziono."}, status=404)

        raw = request.data.get("slots") if isinstance(request.data, dict) else None
        if not isinstance(raw, list):
            return Response({"detail": "Oczekiwano listy slots."}, status=400)

        cleaned = []
        for item in raw:
            if not isinstance(item, dict):
                continue
            try:
                weekday = int(item.get("weekday"))
                if weekday < 0 or weekday > 6:
                    continue
                start_s = str(item.get("start_time") or "09:00")
                end_s = str(item.get("end_time") or "17:00")
                start_t = time.fromisoformat(start_s[:5])
                end_t = time.fromisoformat(end_s[:5])
            except (TypeError, ValueError):
                continue
            if end_t <= start_t:
                continue
            cleaned.append(
                AgentWorkSlot(
                    agent=agent,
                    weekday=weekday,
                    start_time=start_t,
                    end_time=end_t,
                    is_duty=bool(item.get("is_duty")),
                    label=str(item.get("label") or "")[:100],
                )
            )

        AgentWorkSlot.objects.filter(agent=agent).delete()
        AgentWorkSlot.objects.bulk_create(cleaned)
        return self.get(request, pk)
