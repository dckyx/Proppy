"""
Popularność oferty (heat) — leady, prezentacje, spotkania.
Oferta „na ogniu”, gdy heat >= HOT_THRESHOLD i status aktywny/rezerwacja.
"""

from __future__ import annotations

from django.db.models import Count, Q, QuerySet

# 1 prezentacja (=5) albo lead+spotkania — próg świadomej popularności
HOT_THRESHOLD = 5


def annotate_heat(qs: QuerySet) -> QuerySet:
    return qs.annotate(
        _leads_n=Count("leads", distinct=True),
        _viewings_n=Count("viewings", distinct=True),
        _appts_n=Count(
            "appointments",
            filter=~Q(appointments__status="cancelled"),
            distinct=True,
        ),
    )


def heat_score(obj) -> int:
    leads = getattr(obj, "_leads_n", None)
    viewings = getattr(obj, "_viewings_n", None)
    appts = getattr(obj, "_appts_n", None)
    if leads is None:
        leads = obj.leads.count()
    if viewings is None:
        viewings = obj.viewings.count()
    if appts is None:
        appts = obj.appointments.exclude(status="cancelled").count()
    return int(leads) * 3 + int(viewings) * 5 + int(appts) * 2


def is_hot_property(obj) -> bool:
    if getattr(obj, "status", None) not in {"active", "reserved"}:
        return False
    return heat_score(obj) >= HOT_THRESHOLD
