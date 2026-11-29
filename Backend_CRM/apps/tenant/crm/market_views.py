"""Ceny rynkowe (np. NBP) dla panelu biura: tylko odczyt, dane wspólne dla platformy."""

from rest_framework.response import Response
from rest_framework.views import APIView

from apps.public.agencies import market_prices as mp
from apps.public.agencies.models import MarketPrice
from apps.tenant.users.permissions import CrmAuthMixin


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
