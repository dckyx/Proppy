from django.db import migrations, models


def address_to_street(apps, schema_editor):
    """Stary jednolinijkowy adres trafia do ulicy (przycięty do 150 znaków)."""
    Client = apps.get_model("crm", "Client")
    for client in Client.objects.exclude(address="").only("id", "address"):
        value = (client.address or "").strip()[:150]
        Client.objects.filter(pk=client.pk).update(address_street=value)


def parts_to_address(apps, schema_editor):
    """Wstecz: składa jedną linię 'ulica numer, kod miasto' z osobnych pól."""
    Client = apps.get_model("crm", "Client")
    for client in Client.objects.all().only(
        "id",
        "address_city",
        "address_postal_code",
        "address_street",
        "address_house_number",
    ):
        street = f"{client.address_street} {client.address_house_number}".strip()
        city = f"{client.address_postal_code} {client.address_city}".strip()
        value = ", ".join(part for part in (street, city) if part)[:255]
        if value:
            Client.objects.filter(pk=client.pk).update(address=value)


class Migration(migrations.Migration):

    dependencies = [
        ("crm", "0018_contract_file_audit"),
    ]

    operations = [
        migrations.AddField(
            model_name="client",
            name="address_city",
            field=models.CharField(blank=True, default="", max_length=100),
        ),
        migrations.AddField(
            model_name="client",
            name="address_postal_code",
            field=models.CharField(blank=True, default="", max_length=10),
        ),
        migrations.AddField(
            model_name="client",
            name="address_street",
            field=models.CharField(blank=True, default="", max_length=150),
        ),
        migrations.AddField(
            model_name="client",
            name="address_house_number",
            field=models.CharField(blank=True, default="", max_length=20),
        ),
        migrations.RunPython(address_to_street, parts_to_address),
        migrations.RemoveField(model_name="client", name="address"),
    ]
