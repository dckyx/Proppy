from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("properties", "0007_storage_refs_charfield"),
    ]

    operations = [
        migrations.AddField(
            model_name="propertygallery",
            name="variants",
            field=models.JSONField(blank=True, default=list),
        ),
    ]
