"""Konfiguracja Celery, czyli zadań wykonywanych w tle (np. wycena oferty)."""

import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Backend_CRM.settings")

app = Celery("Backend_CRM")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
