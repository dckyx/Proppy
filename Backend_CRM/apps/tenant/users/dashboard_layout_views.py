"""Układ kafelków pulpitu zapisany per użytkownik."""

from __future__ import annotations

from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tenant.users.permissions import CrmAuthMixin, user_is_admin



# Statystyki biura: wykresy widoczne tylko dla administratora
OFFICE_STAT_WIDGETS = (
    "office_properties",
    "office_leads",
    "office_activity",
    "office_contracts",
    "office_agents",
    "office_prices",
)


# Dozwolone id widżetów pulpitu (katalog FE)
DASHBOARD_WIDGET_IDS = frozenset(
    {
        "stats_kpis",
        "appointments_today",
        "open_tasks",
        "new_leads",
        "matches_summary",
        "quick_actions",
        "properties_status",
        "week_appointments",
        "market_prices",
        *OFFICE_STAT_WIDGETS,
    }
)


DASHBOARD_WIDGET_SIZES = frozenset(
    {"1x1", "1x2", "2x2", "2x3", "2x4", "4x2", "4x3", "4x4"}
)


DEFAULT_WIDGET_SIZES = {
    "stats_kpis": "4x2",
    "appointments_today": "2x3",
    "open_tasks": "2x3",
    "new_leads": "2x3",
    "matches_summary": "2x2",
    "quick_actions": "2x2",
    "properties_status": "2x3",
    "week_appointments": "4x3",
    "office_properties": "2x3",
    "office_leads": "2x3",
    "office_activity": "4x3",
    "office_contracts": "2x3",
    "office_agents": "2x3",
    "office_prices": "2x3",
    "market_prices": "2x3",
}


DEFAULT_DASHBOARD_LAYOUT = [
    {"id": "stats_kpis", "size": "4x2", "x": 0, "y": 0},
    {"id": "appointments_today", "size": "2x3", "x": 0, "y": 2},
    {"id": "open_tasks", "size": "2x3", "x": 2, "y": 2},
    {"id": "new_leads", "size": "2x3", "x": 0, "y": 5},
    {"id": "matches_summary", "size": "2x2", "x": 2, "y": 5},
]


def _clamp_int(value, default: int = 0, minimum: int = 0, maximum: int = 64) -> int:
    try:
        n = int(value)
    except (TypeError, ValueError):
        return default
    return max(minimum, min(maximum, n))


def _normalize_dashboard_layout(raw, admin: bool = True) -> list[dict]:
    if not isinstance(raw, list) or not raw:
        return [dict(x) for x in DEFAULT_DASHBOARD_LAYOUT]
    seen: set[str] = set()
    cleaned: list[dict] = []
    for item in raw:
        if isinstance(item, str):
            wid = item.strip()
            x = y = None
        elif isinstance(item, dict):
            wid = str(item.get("id") or "").strip()
            x = item.get("x")
            y = item.get("y")
        else:
            continue
        if wid not in DASHBOARD_WIDGET_IDS or wid in seen:
            continue
        if wid in OFFICE_STAT_WIDGETS and not admin:
            continue
        seen.add(wid)
        # Rozmiar jest stały per widżet — klient nie może go zmieniać
        cleaned.append(
            {
                "id": wid,
                "size": DEFAULT_WIDGET_SIZES.get(wid, "1x2"),
                "x": _clamp_int(x, 0, 0, 3),
                "y": _clamp_int(y, 0, 0, 64),
            }
        )
    return cleaned or [dict(x) for x in DEFAULT_DASHBOARD_LAYOUT]


class DashboardLayoutView(CrmAuthMixin, APIView):
    """GET/PUT preferencji widżetów pulpitu (id + rozmiar siatki)."""

    def get(self, request):
        layout = _normalize_dashboard_layout(
            getattr(request.user, "dashboard_layout", None), admin=user_is_admin(request.user)
        )
        return Response(
            {
                "widgets": layout,
                "available": sorted(
                    w for w in DASHBOARD_WIDGET_IDS if user_is_admin(request.user) or w not in OFFICE_STAT_WIDGETS
                ),
                "sizes": sorted(DASHBOARD_WIDGET_SIZES),
            }
        )

    def put(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        raw = data.get("widgets")
        if not isinstance(raw, list):
            return Response(
                {"detail": "Oczekiwano listy widgets."},
                status=400,
            )
        cleaned = _normalize_dashboard_layout(raw, admin=user_is_admin(request.user))
        request.user.dashboard_layout = cleaned
        request.user.save(update_fields=["dashboard_layout"])
        return Response(
            {
                "widgets": cleaned,
                "available": sorted(
                    w for w in DASHBOARD_WIDGET_IDS if user_is_admin(request.user) or w not in OFFICE_STAT_WIDGETS
                ),
                "sizes": sorted(DASHBOARD_WIDGET_SIZES),
            }
        )
