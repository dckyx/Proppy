from django.apps import AppConfig


class OperationsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.tenant.operations'

    def ready(self):
        # Rejestracja odbiorników zdarzeń domenowych (audyt, powiadomienia)
        from apps.tenant.operations import event_handlers  # noqa: F401
