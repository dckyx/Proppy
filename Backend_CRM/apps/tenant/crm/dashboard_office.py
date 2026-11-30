"""Pulpit: statystyki biura."""

from __future__ import annotations

from datetime import timedelta

from django.db.models import Count
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.crm.dashboard_common import _agent_qs
from apps.tenant.crm.models import AgencyContract, Appointment, PropertyViewing
from apps.tenant.properties.models import Property
from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin



def _month_start(d, back: int):
    """Zwraca pierwszy dzień miesiąca cofnięty o `back` miesięcy."""
    y, m = d.year, d.month - back
    while m <= 0:
        m += 12
        y -= 1
    return d.replace(year=y, month=m, day=1)


class DashboardOfficeStatsView(CrmAuthMixin, APIView):
    """Statystyki biura dla administratora, z których robimy wykresy na pulpicie."""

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
