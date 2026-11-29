from django.apps import AppConfig


class OperationsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.tenant.operations'

    def ready(self):
        # Rejestracja odbiorników zdarzeń domenowych (audyt, powiadomienia)
        from apps.tenant.operations.notifications import handlers  # noqa: F401
