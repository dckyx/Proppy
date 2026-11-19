"""
Celery — zadania asynchroniczne (wycena oferty).

Bez workera Redis: CELERY_TASK_ALWAYS_EAGER=True (domyślnie w DEBUG)
uruchamia zadania w tym samym procesie — FE nadal polluje status.
"""

import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Backend_CRM.settings")

app = Celery("Backend_CRM")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
