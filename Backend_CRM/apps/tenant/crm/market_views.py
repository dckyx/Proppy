"""Ceny rynkowe (np. NBP) dla panelu biura: tylko odczyt, dane wspólne dla platformy."""

import logging

from rest_framework.response import Response
from rest_framework.views import APIView

from apps.public.agencies import market_prices as mp
from apps.public.agencies.models import MarketPrice
from apps.tenant.operations.valuation import rcn
from apps.tenant.users.permissions import CrmAuthMixin

logger = logging.getLogger(__name__)

TRANSACTION_RADIUS_RANGE = (20, 2000)


class MarketPricesView(CrmAuthMixin, APIView):
    """GET ?city=X -> serie (rynek x rodzaj ceny) oraz lista dostępnych miast."""

    def get(self, request):
        cities = list(
            MarketPrice.objects.order_by("city").values_list("city", flat=True).distinct()
        )
        city = (request.query_params.get("city") or "").strip()
        # Nazwa kanoniczna (wielkość liter z bazy), żeby lista wyboru w UI się zgadzała.
        canonical = next((c for c in cities if c.lower() == city.lower()), None)
        city = canonical or (city if city else (cities[0] if cities else ""))
        data = {}
        for seg in ("primary", "secondary"):
            for typ in ("offer", "transaction"):
                pts = mp.series(city, seg, typ) if city else []
                if pts:
                    data[f"{seg}_{typ}"] = pts
        source = (
            MarketPrice.objects.filter(city__iexact=city).values_list("source", flat=True).first()
            if city
            else None
        )
        return Response({"cities": cities, "city": city, "series": data, "source": source})


class MarketTransactionsView(CrmAuthMixin, APIView):
    """
    GET ?lat=&lng=&type=flat|house|plot&radius=  ->  transakcje z rejestru RCN wokół punktu,
    od najnowszej, ze współrzędnymi (narzędzie „Ceny transakcyjne” na mapie).
    """

    def get(self, request):
        try:
            lat = float(request.query_params.get("lat", ""))
            lng = float(request.query_params.get("lng", ""))
            radius = int(request.query_params.get("radius", 500))
        except ValueError:
            return Response({"detail": "Nieprawidłowe współrzędne lub promień."}, status=400)
        if not (48.5 <= lat <= 55.5 and 13.5 <= lng <= 24.5):
            return Response({"detail": "Punkt leży poza Polską."}, status=400)
        lo, hi = TRANSACTION_RADIUS_RANGE
        radius = max(lo, min(hi, radius))
        ptype = request.query_params.get("type", "flat")
        if ptype not in rcn.PROP_TYPE_TO_RCN:
            return Response({"detail": "Nieznany typ nieruchomości."}, status=400)
        try:
            data = rcn.list_transactions(lng, lat, property_type=ptype, radius_m=radius)
        except Exception:  # noqa: BLE001 - zewnętrzny serwis (Geoportal) bywa niedostępny
            logger.warning("Pobranie transakcji RCN nie powiodło się", exc_info=True)
            return Response(
                {"detail": "Rejestr RCN (Geoportal) jest chwilowo niedostępny. Spróbuj ponownie."},
                status=502,
            )
        return Response(data)
