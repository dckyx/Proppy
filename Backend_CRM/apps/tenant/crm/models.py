from django.contrib.gis.db import models as gis_models
from django.db import models


class Client(models.Model):
    """Klient biura — kupujący i/lub sprzedający, przypisany do agenta."""

    agent = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="clients",
    )
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    is_buyer = models.BooleanField(default=False)
    is_seller = models.BooleanField(default=False)
    status = models.CharField(max_length=50, default="lead")
    notes = models.TextField(blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.first_name} {self.last_name}"


class ClientRequirement(models.Model):
    """Wymagania zakupowe klienta (OneToOne) — baza pod matching."""

    client = models.OneToOneField(
        Client, on_delete=models.CASCADE, related_name="requirements"
    )
    min_price = models.DecimalField(
        max_digits=15, decimal_places=2, null=True, blank=True
    )
    max_price = models.DecimalField(
        max_digits=15, decimal_places=2, null=True, blank=True
    )
    property_type = models.CharField(max_length=50, blank=True)
    min_area = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    max_area = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    search_point = gis_models.PointField(srid=4326, null=True, blank=True)
    radius_km = models.IntegerField(null=True, blank=True)
    # Nazwane lokalizacje, np. [{"city": "Białystok", "district": "Bojary"}].
    # Oferta pasuje, gdy jest w którejś z nich albo w promieniu od pinezki.
    locations = models.JSONField(default=list, blank=True)


class Lead(models.Model):
    property = models.ForeignKey(
        "properties.Property", on_delete=models.CASCADE, related_name="leads"
    )
    name = models.CharField(max_length=255)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    message = models.TextField(blank=True)
    status = models.CharField(max_length=50)


class ClientPropertyMatch(models.Model):
    """Wynik matchingu klienta z ofertą (score + feedback)."""

    client = models.ForeignKey(
        Client, on_delete=models.CASCADE, related_name="matches"
    )
    property = models.ForeignKey(
        "properties.Property", on_delete=models.CASCADE, related_name="matches"
    )
    match_score = models.IntegerField()
    is_notified = models.BooleanField(default=False)
    client_feedback = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["client", "property"],
                name="uniq_client_property_match",
            )
        ]


class Appointment(models.Model):
    agent = models.ForeignKey(
        "users.User", on_delete=models.CASCADE, related_name="appointments"
    )
    client = models.ForeignKey(
        Client, on_delete=models.CASCADE, related_name="appointments"
    )
    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="appointments",
    )
    start_time = models.DateTimeField()
    end_time = models.DateTimeField()
    meeting_type = models.CharField(max_length=50)
    status = models.CharField(max_length=50)


class Task(models.Model):
    agent = models.ForeignKey(
        "users.User", on_delete=models.CASCADE, related_name="tasks"
    )
    client = models.ForeignKey(
        Client,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="tasks",
    )
    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="tasks",
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    due_date = models.DateTimeField(null=True, blank=True)
    is_completed = models.BooleanField(default=False)


class PropertyViewing(models.Model):
    property = models.ForeignKey(
        "properties.Property", on_delete=models.CASCADE, related_name="viewings"
    )
    client = models.ForeignKey(
        Client, on_delete=models.CASCADE, related_name="viewings"
    )
    agent = models.ForeignKey(
        "users.User", on_delete=models.CASCADE, related_name="viewings"
    )
    viewing_date = models.DateTimeField()
    client_feedback = models.TextField(blank=True)
    status = models.CharField(max_length=50)
    price_offered = models.DecimalField(
        max_digits=15, decimal_places=2, null=True, blank=True
    )
    # Termin w kalendarzu agenta (meeting_type="viewing") — utrzymywany przez viewing_sync.
    appointment = models.OneToOneField(
        Appointment,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="viewing",
    )


class AgencyContract(models.Model):
    agent = models.ForeignKey(
        "users.User", on_delete=models.PROTECT, related_name="contracts"
    )
    client = models.ForeignKey(
        Client, on_delete=models.PROTECT, related_name="contracts"
    )
    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="contracts",
    )
    contract_type = models.CharField(max_length=50)
    client_role = models.CharField(max_length=50)
    commission_type = models.CharField(max_length=50)
    commission_value = models.DecimalField(max_digits=10, decimal_places=2)
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=50)
    # Referencja pliku jak w dokumentach oferty (s3://… albo /media/…).
    file_url = models.CharField(max_length=1024, blank=True)
    file_name = models.CharField(max_length=255, blank=True)


class AgentWorkSlot(models.Model):
    """Stałe godziny pracy / dyżury biurowe agenta (0=pon … 6=niedz)."""

    agent = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="work_slots",
    )
    weekday = models.PositiveSmallIntegerField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    is_duty = models.BooleanField(default=False)
    label = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ["agent_id", "weekday", "start_time"]

    def __str__(self):
        kind = "dyżur" if self.is_duty else "praca"
        return f"{self.agent_id} {self.weekday} {self.start_time}-{self.end_time} ({kind})"
