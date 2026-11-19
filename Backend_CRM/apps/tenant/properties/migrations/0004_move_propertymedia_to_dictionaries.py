from django.db import migrations, models


class Migration(migrations.Migration):
    """Usuń PropertyMedia ze stanu aplikacji properties; through wskazuje dictionaries."""

    dependencies = [
        ("dictionaries", "0002_propertymedia"),
        ("properties", "0003_property_media_location_status"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.DeleteModel(name="PropertyMedia"),
                migrations.AlterField(
                    model_name="property",
                    name="media",
                    field=models.ManyToManyField(
                        blank=True,
                        related_name="properties",
                        through="dictionaries.PropertyMedia",
                        to="dictionaries.mediatype",
                    ),
                ),
            ],
            database_operations=[],
        ),
    ]
