# Generated manually for clients/matching CRM API

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("crm", "0002_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="client",
            name="notes",
            field=models.TextField(blank=True, default=""),
            preserve_default=False,
        ),
        migrations.AlterField(
            model_name="client",
            name="status",
            field=models.CharField(default="lead", max_length=50),
        ),
        migrations.AddField(
            model_name="clientrequirement",
            name="max_area",
            field=models.DecimalField(
                blank=True, decimal_places=2, max_digits=10, null=True
            ),
        ),
        migrations.AddConstraint(
            model_name="clientpropertymatch",
            constraint=models.UniqueConstraint(
                fields=("client", "property"),
                name="uniq_client_property_match",
            ),
        ),
    ]
