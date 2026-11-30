"""Popularność oferty (heat) liczona z leadów, prezentacji i spotkań."""

from __future__ import annotations

from django.db.models import Count, IntegerField, OuterRef, QuerySet, Subquery
from django.db.models.functions import Coalesce

# jedna prezentacja (to 5 punktów) albo lead i spotkania
HOT_THRESHOLD = 5


def _count_for(qs: QuerySet, relation: str, exclude: dict | None = None) -> Coalesce:
    """Zlicza powiązane rekordy jako podzapytanie, żeby JOIN-y nie mnożyły wierszy."""
    related = qs.model._meta.get_field(relation)
    inner = (
        related.related_model.objects.filter(**{related.field.name: OuterRef("pk")})
        .exclude(**(exclude or {}))
        .order_by()
        .values(related.field.name)
        .annotate(n=Count("pk"))
        .values("n")
    )
    return Coalesce(Subquery(inner, output_field=IntegerField()), 0)


def annotate_heat(qs: QuerySet) -> QuerySet:
    # używamy podzapytań zamiast trzech JOIN-ów z GROUP BY, bo tamto zapytanie było bardzo wolne
    return qs.annotate(
        _leads_n=_count_for(qs, "leads"),
        _viewings_n=_count_for(qs, "viewings"),
        _appts_n=_count_for(qs, "appointments", exclude={"status": "cancelled"}),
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
