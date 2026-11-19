"""
Gdy BFF Next.js woła API jako localhost:8000, django-tenants wybiera schemat publiczny.
Preferuj X-Tenant-Host / X-Forwarded-Host — właściwy tenant biura (PostGIS zablokowany).
"""

from django.conf import settings


RESERVED = set(
    getattr(
        settings,
        "RESERVED_TENANT_SCHEMA_NAMES",
        ("tiger", "tiger_data", "topology", "public"),
    )
)


class TenantHostHeaderMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        forwarded = (
            request.META.get("HTTP_X_TENANT_HOST")
            or request.META.get("HTTP_X_FORWARDED_HOST")
        )
        if forwarded:
            host = forwarded.split(",")[0].strip().lower()
            hostname = host.split(":")[0]
            # Nie traktuj schematów systemowych PostGIS jako tenantów
            if hostname.split(".")[0].replace("-", "_") in {
                name.replace("-", "_") for name in RESERVED
            }:
                pass
            else:
                request.META["HTTP_HOST"] = host
                request.META["SERVER_NAME"] = hostname
        return self.get_response(request)
