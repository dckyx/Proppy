from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
import os

from apps.public.agencies.platform_views import enter_tenant, exit_tenant
from apps.tenant.crm.calendar_views import CalendarFeedView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/public/', include('apps.tenant.properties.public_urls')),
    path('api/crm/', include('apps.tenant.properties.crm_urls')),
    path('api/auth/', include('apps.tenant.users.auth_urls')),
    path('api/calendar/<str:token>/', CalendarFeedView.as_view(), name='calendar-feed'),
    path('api/platform/', include('apps.public.agencies.platform_urls')),
    # Te same trasy — Wejdź/Wyjdź działają w adminie tenanta (superużytkownik platformy)
    path(
        'platform/tenants/<str:schema_name>/enter/',
        enter_tenant,
        name='platform_enter_tenant',
    ),
    path('platform/tenants/exit/', exit_tenant, name='platform_exit_tenant'),
]

# Serwuj MEDIA przy DEBUG albo gdy SERVE_MEDIA=1 (Docker bez nginx).
if settings.DEBUG or os.environ.get("SERVE_MEDIA", "").lower() in {
    "1",
    "true",
    "yes",
}:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
