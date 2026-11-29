from django.db import migrations, models


def mark_first_admin_as_owner(apps, schema_editor):
    """Właścicielem istniejącego biura zostaje jego pierwszy administrator."""
    User = apps.get_model("users", "User")
    first = (
        User.objects.filter(role="admin", is_superuser=False)
        .order_by("id")
        .first()
    )
    if first is not None:
        User.objects.filter(pk=first.pk).update(is_owner=True)


class Migration(migrations.Migration):
    dependencies = [("users", "0008_user_email_notify_appointments_and_more")]

    operations = [
        migrations.AddField(
            model_name="user",
            name="is_owner",
            field=models.BooleanField(default=False),
        ),
        migrations.RunPython(mark_first_admin_as_owner, migrations.RunPython.noop),
    ]
