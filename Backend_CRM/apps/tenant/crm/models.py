from django.contrib.gis.db import models as gis_models
from django.db import models


class Client(models.Model):
    """Model klienta biura. Klient jest kupującym i/lub sprzedającym i ma przypisanego agenta."""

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
    # adres zamieszkania klienta (dane osobowe, tylko w API panelu CRM)
    address_city = models.CharField(max_length=100, blank=True, default="")
    address_postal_code = models.CharField(max_length=10, blank=True, default="")
    address_street = models.CharField(max_length=150, blank=True, default="")
    address_house_number = models.CharField(max_length=20, blank=True, default="")
    is_buyer = models.BooleanField(default=False)
    is_seller = models.BooleanField(default=False)
    status = models.CharField(max_length=50, default="lead")
    notes = models.TextField(blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.first_name} {self.last_name}"


class ClientRequirement(models.Model):
    """Wymagania klienta przy zakupie (każdy klient ma jedne). To podstawa dopasowania ofert."""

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
    # nazwane lokalizacje, np. [{"city": "Białystok", "district": "Bojary"}]
    locations = models.JSONField(default=list, blank=True)
    # obszary na mapie [{"lat", "lng", "radius_km", "label"}]
    areas = models.JSONField(default=list, blank=True)


class Lead(models.Model):
    property = models.ForeignKey(
        "properties.Property", on_delete=models.CASCADE, related_name="leads"
    )
    name = models.CharField(max_length=255)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    message = models.TextField(blank=True)
    status = models.CharField(max_length=50)
    # skąd jest lead: z formularza na stronie albo wpisany ręcznie
    source = models.CharField(
        max_length=20,
        choices=[
            ("website", "Strona biura"),
            ("phone", "Telefon"),
            ("office", "Wizyta w biurze"),
            ("other", "Inne"),
        ],
        default="website",
    )
    # klient utworzony z tego leada (po zamianie albo umówieniu spotkania)
    client = models.ForeignKey(
        Client,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="leads",
    )


class ClientPropertyMatch(models.Model):
    """Wynik dopasowania klienta do oferty (punkty i feedback)."""

    client = models.ForeignKey(
        Client, on_delete=models.CASCADE, related_name="matches"
    )
    property = models.ForeignKey(
        "properties.Property", on_delete=models.CASCADE, related_name="matches"
    )
    match_score = models.IntegerField()
    is_notified = models.BooleanField(default=False)
    # kiedy ofertę wysłano klientowi e-mailem i kiedy wygenerowano z niej PDF
    emailed_at = models.DateTimeField(null=True, blank=True)
    pdf_at = models.DateTimeField(null=True, blank=True)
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
    # puste tylko przy spotkaniu z kimś, kogo nie ma w bazie
    client = models.ForeignKey(
        Client,
        on_delete=models.CASCADE,
        related_name="appointments",
        null=True,
        blank=True,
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
    # kiedy wysłano przypomnienie przed spotkaniem (None oznacza, że jeszcze nie)
    reminder_sent_at = models.DateTimeField(null=True, blank=True)
    # spotkanie w sprawie pozyskania oferty: oferta spoza CRM, adres i kontakt do właściciela
    external_offer_url = models.URLField(max_length=500, blank=True, default="")
    address = models.CharField(max_length=255, blank=True, default="")
    contact_name = models.CharField(max_length=255, blank=True, default="")
    contact_phone = models.CharField(max_length=40, blank=True, default="")
    contact_email = models.EmailField(blank=True, default="")
    # kiedy klient dostał e-mail o spotkaniu (None oznacza, że nie dostał)
    client_notified_at = models.DateTimeField(null=True, blank=True)
    # opis i notatki do spotkania (wewnętrzne, dla każdego typu)
    description = models.TextField(blank=True, default="")
    # inni agenci zaproszeni na spotkanie (widzą je w swoim kalendarzu)
    attendees = models.ManyToManyField(
        "users.User", related_name="attending_appointments", blank=True
    )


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
    # termin w kalendarzu agenta (meeting_type="viewing")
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
    # odwołanie do pliku w S3 (s3://bucket/key), tak jak w dokumentach oferty
    file_url = models.CharField(max_length=1024, blank=True)
    file_name = models.CharField(max_length=255, blank=True)
    # kto i kiedy wgrał plik oraz kto i kiedy go ostatnio zmienił (przy pierwszym wgraniu to samo)
    file_size = models.PositiveIntegerField(null=True, blank=True)
    file_uploaded_at = models.DateTimeField(null=True, blank=True)
    file_uploaded_by = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="contract_files_uploaded",
    )
    file_modified_at = models.DateTimeField(null=True, blank=True)
    file_modified_by = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="contract_files_modified",
    )


class AgentWorkSlot(models.Model):
    """Stałe godziny pracy i dyżury agenta w biurze (0 to poniedziałek, 6 to niedziela)."""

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


class DeletionRequest(models.Model):
    """Zabezpieczenie przy usuwaniu: klienta usuniętego przez agenta musi zatwierdzić administrator, a konto użytkownika usuwa się dopiero po kliknięciu linku z maila."""

    KIND_CHOICES = [("client", "Klient"), ("user", "Użytkownik")]
    STATUS_CHOICES = [
        ("pending", "Oczekuje"),
        ("approved", "Zatwierdzone"),
        ("rejected", "Odrzucone"),
        ("cancelled", "Anulowane"),
        ("expired", "Wygasło"),
    ]

    kind = models.CharField(max_length=10, choices=KIND_CHOICES)
    target_id = models.PositiveIntegerField()
    target_label = models.CharField(max_length=255, blank=True)
    requested_by = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        related_name="deletion_requests",
    )
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="pending")
    # dla użytkownika: {"assignments": {"<id oferty>": <id agenta>}}, czyli kto przejmie jego oferty
    payload = models.JSONField(default=dict, blank=True)
    # skrót tokenu z e-maila (samego tokenu nie zapisujemy)
    token_hash = models.CharField(max_length=64, blank=True, db_index=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    decided_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-id"]
