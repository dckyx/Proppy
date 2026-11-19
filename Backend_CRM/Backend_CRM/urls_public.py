from django.contrib import admin
from django.urls import include, path

from apps.public.agencies.platform_views import enter_tenant, exit_tenant

urlpatterns = [
    path("admin/", admin.site.urls),
    path(
        "platform/tenants/<str:schema_name>/enter/",
        enter_tenant,
        name="platform_enter_tenant",
    ),
    path("platform/tenants/exit/", exit_tenant, name="platform_exit_tenant"),
    path("api/platform/admin/", include("apps.public.agencies.platform_admin_urls")),
    path("api/platform/", include("apps.public.agencies.platform_urls")),
]
