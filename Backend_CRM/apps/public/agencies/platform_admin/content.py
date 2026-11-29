"""Panel platformy: zapytania kontaktowe, biura demo i ceny rynkowe."""

from __future__ import annotations

from apps.public.agencies import demo as demo_ops
from apps.public.agencies import market_prices as mp
from apps.public.agencies.models import Agency, ContactRequest, MarketPrice, PlatformSettings
from apps.public.agencies.provision import login_url_for, normalize_slug, validate_slug
import logging

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response

from apps.public.agencies.platform_admin.agencies import (
    _one,
    _tenant_agencies,
    _welcome_mail,
)
from apps.public.agencies.platform_admin.base import AdminView, _audit

logger = logging.getLogger(__name__)


class InquiryListView(AdminView):
    """Zapytania z formularza kontaktowego (po nich administrator zakłada biura)."""

    def get(self, request):
        return Response(
            [
                {
                    "id": r.id,
                    "name": r.name,
                    "agency_name": r.agency_name,
                    "email": r.email,
                    "phone": r.phone,
                    "message": r.message,
                    "handled": r.handled,
                    "created_at": r.created_at,
                }
                for r in ContactRequest.objects.all()[:300]
            ]
        )


class InquiryDetailView(AdminView):
    def patch(self, request, pk: int):
        row = get_object_or_404(ContactRequest, pk=pk)
        if "handled" in request.data:
            row.handled = bool(request.data["handled"])
            row.save(update_fields=["handled"])
        return Response({"id": row.id, "handled": row.handled})

    def delete(self, request, pk: int):
        get_object_or_404(ContactRequest, pk=pk).delete()
        return Response(status=204)


def _slug_from_name(name: str) -> str:
    """Adres techniczny z nazwy biura; przy zajętym dokłada numer."""
    import unicodedata

    ascii_name = unicodedata.normalize("NFKD", name.replace("ł", "l").replace("Ł", "L")).encode("ascii", "ignore").decode()
    base = normalize_slug(ascii_name) or "demo"
    for candidate in [base] + [f"{base[:44]}-{n}" for n in range(2, 50)]:
        if not validate_slug(candidate) and not Agency.objects.filter(schema_name=candidate).exists():
            return candidate
    raise ValueError("Nie udało się wygenerować adresu. Podaj go ręcznie.")


class DemoCreateView(AdminView):
    """POST - nowe biuro demonstracyjne z danymi testowymi i gotowymi danymi logowania."""

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        name = str(data.get("name") or "").strip()
        if not name:
            return Response({"detail": "Podaj nazwę biura demo."}, status=400)
        cfg = PlatformSettings.get()
        if cfg.max_agencies and _tenant_agencies().filter(deleted_at__isnull=True).count() >= cfg.max_agencies:
            return Response({"detail": f"Osiągnięto limit biur ({cfg.max_agencies})."}, status=400)
        try:
            slug = normalize_slug(str(data.get("slug") or "")) or _slug_from_name(name)
            err = validate_slug(slug)
            if err:
                return Response({"detail": err}, status=400)
            made = demo_ops.create_demo(name=name, slug=slug, custom_domain=str(data.get("custom_domain") or ""))
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)
        except Exception:
            logger.exception("Nie udało się utworzyć demo")
            return Response({"detail": "Nie udało się utworzyć demo."}, status=500)
        agency = made["agency"]
        _audit(request, "demo_created", agency.name)
        return Response(
            {
                "agency": _one(agency),
                "login_url": made["login_url"],
                "email": made["email"],
                "username": made["username"],
                "password": made["password"],
            },
            status=status.HTTP_201_CREATED,
        )


class DemoActionView(AdminView):
    """Akcje na biurze demo: reset-password | reseed | convert."""

    def post(self, request, pk: int, action: str):
        agency = _tenant_agencies().filter(pk=pk, deleted_at__isnull=True).first()
        if agency is None:
            return Response(status=404)
        if not agency.is_demo:
            return Response({"detail": "To biuro nie jest biurem demo."}, status=400)
        data = request.data if isinstance(request.data, dict) else {}
        try:
            if action == "reset-password":
                creds = demo_ops.reset_demo_password(agency)
                _audit(request, "demo_password_reset", agency.name)
                return Response({**creds, "login_url": login_url_for(_one(agency)["primary_domain"] or "")})
            if action == "reseed":
                demo_ops.reseed_demo(agency)
                _audit(request, "demo_reseeded", agency.name)
                return Response(_one(agency))
            if action == "convert":
                admin_email = str(data.get("admin_email") or "").strip().lower()
                creds = demo_ops.convert_demo(
                    agency,
                    admin_email=admin_email,
                    first_name=str(data.get("admin_first_name") or ""),
                    last_name=str(data.get("admin_last_name") or ""),
                    name=str(data.get("name") or ""),
                )
                row = _one(agency)
                login = login_url_for(row["primary_domain"] or "")
                mailed = _welcome_mail(name=agency.name, to=admin_email, login_url=login, password=creds["password"])
                _audit(request, "demo_converted", agency.name, admin_email)
                payload = {"agency": row, "login_url": login, "mailed": mailed}
                if not mailed:
                    payload["temp_password"] = creds["password"]
                return Response(payload)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)
        except Exception:
            logger.exception("Akcja demo %s nie powiodła się", action)
            return Response({"detail": "Operacja nie powiodła się."}, status=500)
        return Response(status=404)


class MarketPriceView(AdminView):
    """GET: podsumowanie (miasta, zakresy). POST {csv, source}: import. DELETE ?city=: usuń miasto."""

    def get(self, request):
        from django.db.models import Count, Max, Min

        rows = (
            MarketPrice.objects.values("city")
            .annotate(points=Count("id"), first_year=Min("year"), last_year=Max("year"))
            .order_by("city")
        )
        last = MarketPrice.objects.order_by("-updated_at").values_list("updated_at", flat=True).first()
        return Response(
            {
                "total": MarketPrice.objects.count(),
                "updated_at": last,
                "cities": list(rows),
                "template": "; ".join(mp.HEADERS) + "\nWarszawa;wtorny;transakcyjna;2025;3;16800",
            }
        )

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        source = str(data.get("source") or "NBP").strip()[:100] or "NBP"
        rows, errors = mp.parse_csv(str(data.get("csv") or ""))
        if errors:
            return Response({"detail": "Import nie powiódł się.", "errors": errors}, status=400)
        created, updated = mp.import_rows(rows, source)
        _audit(request, "market_prices_import", detail=f"+{created} / ~{updated}")
        return Response({"created": created, "updated": updated})

    def delete(self, request):
        city = (request.query_params.get("city") or "").strip()
        if not city:
            return Response({"detail": "Podaj miasto."}, status=400)
        deleted, _ = MarketPrice.objects.filter(city__iexact=city).delete()
        _audit(request, "market_prices_delete", target=city, detail=str(deleted))
        return Response({"deleted": deleted})
