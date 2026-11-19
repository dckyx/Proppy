from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('agencies', '0002_agency_site_layout'),
    ]

    operations = [
        migrations.AddField(
            model_name='agency',
            name='listing_settings',
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
