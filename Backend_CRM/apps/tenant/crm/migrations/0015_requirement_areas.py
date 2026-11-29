from django.db import migrations, models


def points_to_areas(apps, schema_editor):
    """Dotychczasowy pojedynczy punkt z promieniem staje się pierwszym obszarem."""
    ClientRequirement = apps.get_model("crm", "ClientRequirement")
    for req in ClientRequirement.objects.exclude(search_point__isnull=True).exclude(
        radius_km__isnull=True
    ):
        req.areas = [
            {
                "lat": req.search_point.y,
                "lng": req.search_point.x,
                "radius_km": int(req.radius_km),
                "label": "",
            }
        ]
        req.save(update_fields=["areas"])


class Migration(migrations.Migration):
    dependencies = [("crm", "0014_deletion_request")]

    operations = [
        migrations.AddField(
            model_name="clientrequirement",
            name="areas",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.RunPython(points_to_areas, migrations.RunPython.noop),
    ]
