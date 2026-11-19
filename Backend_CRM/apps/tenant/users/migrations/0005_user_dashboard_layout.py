from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0004_remove_webauthncredential"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="dashboard_layout",
            field=models.JSONField(blank=True, default=list),
        ),
    ]
