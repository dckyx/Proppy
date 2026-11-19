from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("operations", "0005_notification_link_and_timestamps"),
    ]

    operations = [
        migrations.AddField(
            model_name="valuationrecord",
            name="comparables",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.AddField(
            model_name="valuationrecord",
            name="outliers_removed",
            field=models.PositiveIntegerField(default=0),
        ),
    ]
