"""Pulpit: ranking agentów i gorące oferty."""

from __future__ import annotations

from decimal import Decimal

from django.db.models import Count
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.dashboard_common import (
    _agent_qs,
    _display_name,
    _period_bounds,
    _photo,
)
from apps.tenant.crm.models import AgencyContract, Appointment, PropertyViewing, Task
from apps.tenant.properties.models import Property
from apps.tenant.properties.public_serializers import main_gallery_item
from apps.tenant.properties.storage import image_urls
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin



RANKING_METRICS = ("sold", "clients", "listings")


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
