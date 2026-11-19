from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("operations", "0003_valuation_job_and_export_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name="valuationrecord",
            name="sample_size",
            field=models.PositiveIntegerField(default=0),
        ),
        migrations.AddField(
            model_name="valuationrecord",
            name="median_price_m2",
            field=models.DecimalField(
                blank=True, decimal_places=2, max_digits=10, null=True
            ),
        ),
        migrations.AddField(
            model_name="valuationrecord",
            name="radius_m",
            field=models.PositiveIntegerField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="valuationrecord",
            name="error_message",
            field=models.TextField(blank=True),
        ),
    ]
