"""
Agregaty pulpitu: ranking agentów, hot oferty, grafik tygodnia.
"""

from __future__ import annotations

from datetime import datetime, time, timedelta
from decimal import Decimal

from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.models import (
    AgencyContract,
    AgentWorkSlot,
    Appointment,
    PropertyViewing,
    Task,
)
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin
from apps.tenant.properties.models import Property
from apps.tenant.properties.serializers import main_gallery_item
from apps.tenant.properties.storage import image_urls, resolve_media_url
from apps.tenant.users.models import User

RANKING_METRICS = ("sold", "clients", "listings")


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


class DashboardRankingView(CrmAuthMixin, APIView):
    """
    Ranking agentów wg jednej wybranej statystyki (bez punktów).
    period=week|month · metric=sold|clients|listings
    """

    def get(self, request):
        if not user_is_admin(request.user):
            return Response({"detail": "Tylko administrator."}, status=403)

        period = (request.query_params.get("period") or "week").strip().lower()
        if period not in {"week", "month"}:
            period = "week"
        metric = (request.query_params.get("metric") or "sold").strip().lower()
        if metric not in RANKING_METRICS:
            metric = "sold"
        start, end = _period_bounds(period)
        start_d, end_d = start.date(), end.date()

        agents = list(_agent_qs().order_by("first_name", "last_name"))
        if not agents:
            return Response(
                {
                    "period": period,
                    "metric": metric,
                    "from": start.isoformat(),
                    "to": end.isoformat(),
                    "ranking": [],
                }
            )

        ids = [a.id for a in agents]

        sold = {
            row["agent_id"]: row["c"]
            for row in AgencyContract.objects.filter(
                agent_id__in=ids,
                status="completed",
                property_id__isnull=False,
                start_date__gte=start_d,
                start_date__lte=end_d,
            )
            .values("agent_id")
            .annotate(c=Count("property_id", distinct=True))
        }
        sold_props = {
            row["agent_id"]: row["c"]
            for row in Property.objects.filter(
                agent_id__in=ids,
                deleted_at__isnull=True,
                status__in=["sold", "rented"],
                contracts__status__in=["completed", "active"],
                contracts__start_date__gte=start_d,
                contracts__start_date__lte=end_d,
            )
            .values("agent_id")
            .annotate(c=Count("id", distinct=True))
        }
        for aid, c in sold_props.items():
            sold[aid] = max(sold.get(aid, 0), c)

        client_ids_by_agent: dict[int, set[int]] = {aid: set() for aid in ids}
        for row in (
            Appointment.objects.filter(
                agent_id__in=ids,
                start_time__gte=start,
                start_time__lte=end,
            )
            .exclude(status="cancelled")
            .values("agent_id", "client_id")
        ):
            if row["client_id"]:
                client_ids_by_agent[row["agent_id"]].add(row["client_id"])
        for row in PropertyViewing.objects.filter(
            agent_id__in=ids,
            viewing_date__gte=start,
            viewing_date__lte=end,
        ).values("agent_id", "client_id"):
            if row["client_id"]:
                client_ids_by_agent[row["agent_id"]].add(row["client_id"])
        for row in Task.objects.filter(
            agent_id__in=ids,
            client_id__isnull=False,
            due_date__gte=start,
            due_date__lte=end,
        ).values("agent_id", "client_id"):
            if row["client_id"]:
                client_ids_by_agent[row["agent_id"]].add(row["client_id"])

        listings_contracts = {
            row["agent_id"]: row["c"]
            for row in AgencyContract.objects.filter(
                agent_id__in=ids,
                client_role="seller",
                start_date__gte=start_d,
                start_date__lte=end_d,
            )
            .exclude(status="cancelled")
            .values("agent_id")
            .annotate(c=Count("id"))
        }
        active_listings = {
            row["agent_id"]: row["c"]
            for row in Property.objects.filter(
                agent_id__in=ids,
                deleted_at__isnull=True,
                status__in=["active", "reserved", "draft"],
            )
            .values("agent_id")
            .annotate(c=Count("id"))
        }
        use_portfolio = sum(listings_contracts.values()) == 0

        ranking = []
        for agent in agents:
            aid = agent.id
            stats = {
                "sold": sold.get(aid, 0),
                "clients": len(client_ids_by_agent.get(aid, set())),
                "listings": (
                    active_listings.get(aid, 0)
                    if use_portfolio
                    else listings_contracts.get(aid, 0)
                ),
            }
            ranking.append(
                {
                    "agent_id": aid,
                    "name": _display_name(agent),
                    "photo_url": _photo(agent),
                    "role": agent.role,
                    "value": int(stats[metric]),
                    "stats": stats,
                }
            )

        ranking.sort(key=lambda r: (-r["value"], r["name"].lower()))
        for i, row in enumerate(ranking, start=1):
            row["rank"] = i

        return Response(
            {
                "period": period,
                "metric": metric,
                "listings_mode": "portfolio" if use_portfolio else "contracts",
                "from": start.isoformat(),
                "to": end.isoformat(),
                "ranking": ranking,
            }
        )


class DashboardHotOffersView(CrmAuthMixin, APIView):
    """Najbardziej „oblegane” oferty — admin: biuro, agent: własne."""

    def get(self, request):
        admin = user_is_admin(request.user)
        qs = Property.objects.filter(
            deleted_at__isnull=True,
            status="active",
        ).select_related("agent", "location").prefetch_related("gallery")
        if not admin:
            qs = qs.filter(agent_id=request.user.id)

        from apps.tenant.properties.heat import annotate_heat, heat_score

        qs = annotate_heat(qs)

        scored = []
        for prop in qs[:80]:
            heat = heat_score(prop)
            if heat <= 0:
                continue
            main = main_gallery_item(prop)
            image = image_urls(main.image_url, main.variants)["thumb_url"] if main else None
            city = ""
            loc = getattr(prop, "location", None)
            if loc:
                city = loc.city or ""
            scored.append(
                {
                    "id": prop.id,
                    "title": prop.title,
                    "price": float(prop.price) if isinstance(prop.price, Decimal) else prop.price,
                    "currency": prop.currency,
                    "city": city,
                    "status": prop.status,
                    "property_type": prop.property_type,
                    "transaction_type": prop.transaction_type,
                    "image_url": image,
                    "agent_id": prop.agent_id,
                    "agent_name": _display_name(prop.agent) if prop.agent_id else "",
                    "heat": heat,
                    "is_hot": True,
                    "metrics": {
                        "leads": getattr(prop, "_leads_n", 0),
                        "viewings": getattr(prop, "_viewings_n", 0),
                        "appointments": getattr(prop, "_appts_n", 0),
                    },
                }
            )

        scored.sort(key=lambda x: (-x["heat"], x["title"].lower()))
        return Response(
            {
                "scope": "office" if admin else "mine",
                "offers": scored[:6],
            }
        )


def _default_slots_for(agent_id: int) -> list[dict]:
    """Pon–pt 9:00–17:00 gdy brak zapisanych slotów."""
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
    """Grafik agentów: godziny pracy + dyżury + spotkania w zakresie dat."""

    def get(self, request):
        admin = user_is_admin(request.user)
        now = timezone.localdate()
        # Domyślnie bieżący tydzień (pon–niedz)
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
    """GET/PUT slotów pracy — admin dowolny agent, agent tylko siebie."""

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


def _month_start(d, back: int):
    """Pierwszy dzień miesiąca przesunięty o `back` miesięcy wstecz."""
    y, m = d.year, d.month - back
    while m <= 0:
        m += 12
        y -= 1
    return d.replace(year=y, month=m, day=1)


class DashboardOfficeStatsView(CrmAuthMixin, APIView):
    """Statystyki biura (tylko administrator): dane pod wykresy na pulpicie."""

    def get(self, request):
        if not user_is_admin(request.user):
            return Response({"detail": "Tylko administrator."}, status=403)

        from django.db.models import ExpressionWrapper, F, FloatField, Avg

        from apps.tenant.crm.models import Client, Lead

        props = Property.objects.filter(deleted_at__isnull=True)
        by_status = dict(
            props.values_list("status").annotate(n=Count("id")).values_list("status", "n")
        )
        by_transaction = dict(
            props.values_list("transaction_type")
            .annotate(n=Count("id"))
            .values_list("transaction_type", "n")
        )
        leads_by_status = dict(
            Lead.objects.values_list("status").annotate(n=Count("id")).values_list("status", "n")
        )

        today = timezone.localdate()
        monday = today - timedelta(days=today.weekday())
        weeks = []
        for i in range(7, -1, -1):
            start = monday - timedelta(weeks=i)
            end = start + timedelta(days=7)
            weeks.append(
                {
                    "week_start": start.isoformat(),
                    "viewings": PropertyViewing.objects.filter(
                        viewing_date__date__gte=start, viewing_date__date__lt=end
                    ).count(),
                    "appointments": Appointment.objects.filter(
                        start_time__date__gte=start, start_time__date__lt=end
                    ).count(),
                }
            )

        months = []
        for i in range(5, -1, -1):
            start = _month_start(today, i)
            end = _month_start(today, i - 1) if i > 0 else _month_start(today, -1)
            months.append(
                {
                    "month": start.strftime("%Y-%m"),
                    "contracts": AgencyContract.objects.filter(
                        start_date__gte=start, start_date__lt=end
                    ).count(),
                }
            )

        agents = []
        for a in _agent_qs().order_by("first_name", "last_name"):
            agents.append(
                {
                    "id": a.id,
                    "name": f"{a.first_name} {a.last_name}".strip() or a.email,
                    "offers": props.filter(agent=a).count(),
                    "clients": Client.objects.filter(agent=a, deleted_at__isnull=True).count(),
                }
            )

        price_m2 = [
            {"property_type": row["property_type"], "avg": round(row["avg"] or 0), "count": row["n"]}
            for row in props.filter(transaction_type="sale", area__gt=0)
            .values("property_type")
            .annotate(
                avg=Avg(ExpressionWrapper(F("price_pln_calculated") / F("area"), output_field=FloatField())),
                n=Count("id"),
            )
            .order_by("property_type")
        ]

        return Response(
            {
                "properties_by_status": by_status,
                "properties_by_transaction": by_transaction,
                "leads_by_status": leads_by_status,
                "activity_by_week": weeks,
                "contracts_by_month": months,
                "agents_load": agents,
                "price_per_m2": price_m2,
            }
        )
