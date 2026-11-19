from django.apps import AppConfig


class UserConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = "apps.tenant.users"
    label = 'users'

    def ready(self):
        # Sygnały: superużytkownik publiczny → kopia w tenantach
        from . import signals  # noqa: F401
