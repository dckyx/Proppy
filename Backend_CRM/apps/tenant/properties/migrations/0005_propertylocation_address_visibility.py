# Utworzono ręcznie: pola widoczności adresu lokalizacji

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("properties", "0004_move_propertymedia_to_dictionaries"),
    ]

    operations = [
        migrations.AddField(
            model_name="propertylocation",
            name="building_number",
            field=models.CharField(blank=True, max_length=20),
        ),
        migrations.AddField(
            model_name="propertylocation",
            name="show_building_number",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="propertylocation",
            name="show_exact_location",
            field=models.BooleanField(
                default=False,
                help_text="Pokaż dokładny pin mapy na publicznej ofercie",
            ),
        ),
        migrations.AddField(
            model_name="propertylocation",
            name="show_street",
            field=models.BooleanField(default=True),
        ),
    ]
