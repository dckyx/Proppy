from django.contrib.auth import get_user_model
from django.db import connection
from django.db.models.signals import post_save
from django.dispatch import receiver
from django_tenants.signals import post_schema_sync
from django_tenants.utils import get_public_schema_name

from .platform_sync import (
    sync_all_public_superusers_to_tenant,
    sync_superuser_to_all_tenants,
)


@receiver(post_save, sender=get_user_model())
def mirror_public_superuser_to_tenants(sender, instance, **kwargs):
    """Po zapisie superużytkownika publicznego kopiujemy go do każdego biura."""
    if connection.schema_name != get_public_schema_name():
        return
    if not instance.is_superuser:
        return
    sync_superuser_to_all_tenants(instance)


@receiver(post_schema_sync)
def mirror_superusers_into_new_tenant(sender, tenant, **kwargs):
    """Po utworzeniu schematu biura wgrywamy do niego superużytkowników ze schematu publicznego."""
    schema_name = getattr(tenant, "schema_name", None)
    if not schema_name:
        return
    sync_all_public_superusers_to_tenant(schema_name)
