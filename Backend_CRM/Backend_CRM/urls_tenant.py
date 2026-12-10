from django.contrib import admin
from django.urls import include, path

from apps.public.agencies.platform_views import enter_tenant, exit_tenant
from apps.tenant.crm.calendar_views import CalendarFeedView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/public/', include('apps.tenant.properties.public_urls')),
    path('api/crm/', include('apps.tenant.properties.crm_urls')),
    path('api/auth/', include('apps.tenant.users.auth_urls')),
    path('api/calendar/<str:token>/', CalendarFeedView.as_view(), name='calendar-feed'),
    path('api/platform/', include('apps.public.agencies.platform_urls')),
    # te same trasy, żeby Wejdź/Wyjdź działały też w adminie biura
    path(
        'platform/tenants/<str:schema_name>/enter/',
        enter_tenant,
        name='platform_enter_tenant',
    ),
    path('platform/tenants/exit/', exit_tenant, name='platform_exit_tenant'),
]
