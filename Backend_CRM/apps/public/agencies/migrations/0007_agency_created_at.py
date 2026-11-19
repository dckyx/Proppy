from django.db import migrations, models


def forget_backfill(apps, schema_editor):
    # Django wpisuje auto_now_add istniejącym wierszom datę migracji - to nieprawdziwa data
    # utworzenia, więc dla biur sprzed tej zmiany zostawiamy brak daty.
    apps.get_model("agencies", "Agency").objects.update(created_at=None)


class Migration(migrations.Migration):

    dependencies = [
        ("agencies", "0006_platformauditlog"),
    ]

    operations = [
        migrations.AddField(
            model_name="agency",
            name="created_at",
            field=models.DateTimeField(auto_now_add=True, null=True),
        ),
        migrations.RunPython(forget_backfill, migrations.RunPython.noop),
    ]
