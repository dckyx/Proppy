import django.utils.timezone
from django.db import migrations, models

import apps.public.agencies.models
from apps.public.agencies.models import new_verification_token


def grandfather_domains(apps, schema_editor):
    """Istniejące domeny już działają, więc uznajemy je za potwierdzone; każda dostaje własny token."""
    Domain = apps.get_model("agencies", "Domain")
    now = django.utils.timezone.now()
    for d in Domain.objects.all():
        d.verification_token = new_verification_token()
        d.verified_at = now
        d.save(update_fields=["verification_token", "verified_at"])


class Migration(migrations.Migration):
    dependencies = [("agencies", "0011_marketprice")]

    operations = [
        migrations.AddField(
            model_name="domain",
            name="verification_token",
            field=models.CharField(
                default=apps.public.agencies.models.new_verification_token,
                editable=False,
                max_length=64,
            ),
        ),
        migrations.AddField(
            model_name="domain",
            name="verified_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="platformsettings",
            name="robots_txt_template",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.RunPython(grandfather_domains, migrations.RunPython.noop),
    ]
