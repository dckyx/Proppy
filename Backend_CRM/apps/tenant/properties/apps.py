import sys

from django.apps import AppConfig


class PropertiesConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.tenant.properties'

    def ready(self):
        # brak S3 ma wyłożyć start (runserver, gunicorn, celery, migrate), a nie zapisywać pliki na dysk
        from django.conf import settings

        command = sys.argv[1] if len(sys.argv) > 1 else ''
        if command in getattr(settings, 'STORAGE_STARTUP_CHECK_SKIP_COMMANDS', set()):
            return
        from apps.tenant.properties.storage import validate_storage_config

        validate_storage_config()
