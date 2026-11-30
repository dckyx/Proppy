from django.apps import AppConfig


class UserConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = "apps.tenant.users"
    label = 'users'

    def ready(self):
        # sygnały: superużytkownik publiczny jest kopiowany do każdego biura
        from . import signals  # noqa: F401
