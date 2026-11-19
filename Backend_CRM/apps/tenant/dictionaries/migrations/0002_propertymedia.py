import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    """
    PropertyMedia w dictionaries (ER: property_media przy dict_media_types).
    Tabela już istnieje jako properties_property_media — tylko zmiana stanu.
    """

    dependencies = [
        ("dictionaries", "0001_initial"),
        ("properties", "0003_property_media_location_status"),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.CreateModel(
                    name="PropertyMedia",
                    fields=[
                        (
                            "id",
                            models.BigAutoField(
                                auto_created=True,
                                primary_key=True,
                                serialize=False,
                                verbose_name="ID",
                            ),
                        ),
                        (
                            "location_status",
                            models.CharField(
                                blank=True,
                                choices=[
                                    ("on_site", "Na działce / w budynku"),
                                    ("in_street", "W ulicy"),
                                    ("at_border", "Na granicy działki"),
                                    ("planned", "Planowane"),
                                    ("none", "Brak"),
                                    ("unknown", "Nieznany"),
                                ],
                                default="unknown",
                                max_length=50,
                            ),
                        ),
                        (
                            "media_type",
                            models.ForeignKey(
                                db_column="mediatype_id",
                                on_delete=django.db.models.deletion.CASCADE,
                                related_name="property_links",
                                to="dictionaries.mediatype",
                            ),
                        ),
                        (
                            "property",
                            models.ForeignKey(
                                on_delete=django.db.models.deletion.CASCADE,
                                related_name="media_links",
                                to="properties.property",
                            ),
                        ),
                    ],
                    options={
                        "verbose_name": "Property media",
                        "verbose_name_plural": "Property media",
                        "db_table": "properties_property_media",
                        "unique_together": {("property", "media_type")},
                    },
                ),
            ],
            database_operations=[],
        ),
    ]
