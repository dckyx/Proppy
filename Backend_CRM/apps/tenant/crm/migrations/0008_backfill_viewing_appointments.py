from datetime import timedelta

from django.db import migrations

STATUS = {"scheduled": "scheduled", "completed": "completed", "offer": "completed", "cancelled": "cancelled"}
VIEWING_STATUS = {"scheduled": "scheduled", "completed": "completed", "cancelled": "cancelled", "no_show": "cancelled"}


def backfill(apps, schema_editor):
    Appointment = apps.get_model("crm", "Appointment")
    PropertyViewing = apps.get_model("crm", "PropertyViewing")
    for viewing in PropertyViewing.objects.filter(appointment__isnull=True):
        appt = Appointment.objects.create(
            agent_id=viewing.agent_id,
            client_id=viewing.client_id,
            property_id=viewing.property_id,
            start_time=viewing.viewing_date,
            end_time=viewing.viewing_date + timedelta(hours=1),
            meeting_type="viewing",
            status=STATUS.get(viewing.status, "scheduled"),
        )
        viewing.appointment_id = appt.pk
        viewing.save(update_fields=["appointment"])

    orphans = Appointment.objects.filter(
        meeting_type="viewing", property__isnull=False, viewing__isnull=True
    )
    for appt in orphans:
        PropertyViewing.objects.create(
            appointment_id=appt.pk,
            agent_id=appt.agent_id,
            client_id=appt.client_id,
            property_id=appt.property_id,
            viewing_date=appt.start_time,
            client_feedback="",
            status=VIEWING_STATUS.get(appt.status, "scheduled"),
        )


class Migration(migrations.Migration):
    dependencies = [("crm", "0007_viewing_appointment")]

    operations = [migrations.RunPython(backfill, migrations.RunPython.noop)]
