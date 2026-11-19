"""
Superużytkownik ze schematu publicznego może zarządzać danymi dowolnego tenanta.

Po logowaniu w publicznym adminie (np. localhost:8000/admin/) może „wejść”
w biuro. Middleware przełącza schemat bazy na resztę żądania (ta sama sesja).
"""

from django.conf import settings
from django.db import connection
from django.urls import set_urlconf

SESSION_KEY = "platform_tenant_schema"


def _reserved_schemas():
    return set(
        getattr(
            settings,
            "RESERVED_TENANT_SCHEMA_NAMES",
            ("tiger", "tiger_data", "topology", "public"),
        )
    )


class PlatformTenantAccessMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request.platform_tenant_access = False
        request.platform_tenant = None

        user = getattr(request, "user", None)
        session = getattr(request, "session", None)
        schema_name = session.get(SESSION_KEY) if session is not None else None

        if (
            user is not None
            and user.is_authenticated
            and user.is_superuser
            and schema_name
            and schema_name not in _reserved_schemas()
        ):
            self._activate_tenant(request, schema_name)

        return self.get_response(request)

    def _activate_tenant(self, request, schema_name: str) -> None:
        from apps.public.agencies.models import Agency

        connection.set_schema_to_public()
        try:
            tenant = Agency.objects.get(schema_name=schema_name)
        except Agency.DoesNotExist:
            request.session.pop(SESSION_KEY, None)
            return

        if tenant.deleted_at is not None:
            request.session.pop(SESSION_KEY, None)
            return

        connection.set_tenant(tenant)
        request.tenant = tenant
        request.platform_tenant_access = True
        request.platform_tenant = tenant
        request.urlconf = settings.ROOT_URLCONF
        set_urlconf(request.urlconf)
