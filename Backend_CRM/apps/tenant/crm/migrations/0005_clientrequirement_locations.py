from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("crm", "0004_agentworkslot"),
    ]

    operations = [
        migrations.AddField(
            model_name="clientrequirement",
            name="locations",
            field=models.JSONField(blank=True, default=list),
        ),
    ]
