from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("operations", "0002_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="valuationrecord",
            name="job_status",
            field=models.CharField(default="pending", max_length=20),
        ),
        migrations.AddField(
            model_name="valuationrecord",
            name="pdf_url",
            field=models.URLField(blank=True, max_length=500),
        ),
        migrations.AddField(
            model_name="valuationrecord",
            name="source",
            field=models.CharField(blank=True, default="market_estimate", max_length=100),
        ),
        migrations.AddField(
            model_name="valuationrecord",
            name="currency",
            field=models.CharField(default="PLN", max_length=3),
        ),
        migrations.AlterField(
            model_name="valuationrecord",
            name="average_market_price_m2",
            field=models.DecimalField(
                blank=True, decimal_places=2, max_digits=10, null=True
            ),
        ),
        migrations.AlterField(
            model_name="valuationrecord",
            name="lowest_market_price",
            field=models.DecimalField(
                blank=True, decimal_places=2, max_digits=10, null=True
            ),
        ),
        migrations.AlterField(
            model_name="valuationrecord",
            name="highest_market_price",
            field=models.DecimalField(
                blank=True, decimal_places=2, max_digits=10, null=True
            ),
        ),
        migrations.AddField(
            model_name="propertyexport",
            name="external_id",
            field=models.CharField(blank=True, max_length=100),
        ),
        migrations.AddField(
            model_name="propertyexport",
            name="error_message",
            field=models.TextField(blank=True),
        ),
        migrations.AlterField(
            model_name="propertyexport",
            name="status",
            field=models.CharField(default="pending", max_length=50),
        ),
    ]
