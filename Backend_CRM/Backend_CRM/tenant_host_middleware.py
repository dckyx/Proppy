"""Middleware, który wybiera biuro na podstawie hosta, gdy Next.js woła API jako localhost:8000."""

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
            # schematów systemowych PostGIS nie traktujemy jak biur
            if hostname.split(".")[0].replace("-", "_") in {
                name.replace("-", "_") for name in RESERVED
            }:
                pass
            else:
                # domena klienta: Django dostaje host z domeną platformy tego biura, a oryginalny host zostaje w META
                from apps.public.agencies.domains import (
                    is_platform_host,
                    platform_host_for,
                )

                if not is_platform_host(hostname) and "." in hostname:
                    mapped = platform_host_for(hostname)
                    if mapped:
                        request.META["ORIGINAL_HOST"] = host
                        host = mapped
                        hostname = mapped
                request.META["HTTP_HOST"] = host
                request.META["SERVER_NAME"] = hostname
        return self.get_response(request)
