"""Konfiguracja ASGI dla projektu Backend_CRM. Udostępnia zmienną `application`, której używa serwer."""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Backend_CRM.settings')

application = get_asgi_application()
