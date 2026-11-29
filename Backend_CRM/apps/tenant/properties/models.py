"""Modele nieruchomości tenanta: oferta bazowa, typy (mieszkanie/dom/działka), media, pliki."""

from django.contrib.gis.db import models as gis_models
from django.db import models


class Property(models.Model):
    owner = models.ForeignKey('crm.Client', on_delete=models.PROTECT, related_name='owned_properties')
    agent = models.ForeignKey('users.User', on_delete=models.PROTECT, related_name='managed_properties')

    property_type = models.CharField(max_length=50)
    transaction_type = models.CharField(max_length=50)
    status = models.CharField(max_length=50)
    title = models.CharField(max_length=255)
    description = models.TextField()
    area = models.DecimalField(max_digits=10, decimal_places=2)
    price = models.DecimalField(max_digits=15, decimal_places=2)
    currency = models.CharField(max_length=3, default='PLN')
    price_pln_calculated = models.DecimalField(max_digits=15, decimal_places=2)
    show_owner_contact = models.BooleanField(default=False)
    key_number = models.CharField(max_length=50, blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    heating = models.ManyToManyField('dictionaries.HeatingType', blank=True)
    media = models.ManyToManyField(
        'dictionaries.MediaType',
        through='dictionaries.PropertyMedia',
        blank=True,
        related_name='properties',
    )
    security = models.ManyToManyField('dictionaries.SecurityType', blank=True)
    features = models.ManyToManyField('dictionaries.AdditionalFeature', blank=True)

    def __str__(self):
        return self.title


class PropertyFlat(Property):
    rooms = models.IntegerField()
    floor = models.IntegerField()
    total_floors = models.IntegerField()
    market_type = models.CharField(max_length=50)
    finish_condition = models.CharField(max_length=50)
    build_year = models.IntegerField(null=True, blank=True)
    material = models.CharField(max_length=100, blank=True)
    windows = models.CharField(max_length=50, blank=True)
    energy_certificate = models.CharField(max_length=100, blank=True)
    ownership_form = models.CharField(max_length=100)
    rent_admin = models.DecimalField(max_digits=10, decimal_places=2)
    deposit = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)


class PropertyHouse(Property):
    plot_area = models.DecimalField(max_digits=10, decimal_places=2)
    total_floors = models.IntegerField()
    market_type = models.CharField(max_length=50)
    finish_condition = models.CharField(max_length=50)
    roof_type = models.CharField(max_length=50)
    build_year = models.IntegerField(null=True, blank=True)
    material = models.CharField(max_length=100, blank=True)
    windows = models.CharField(max_length=50, blank=True)
    energy_certificate = models.CharField(max_length=100, blank=True)
    building_type = models.CharField(max_length=50)
    is_recreational = models.BooleanField(default=False)


class PropertyPlot(Property):
    plot_type = models.CharField(max_length=50)
    shape = models.CharField(max_length=50)
    width = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    length = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    road_type = models.CharField(max_length=50)
    has_mpzp = models.BooleanField(default=False)
    has_wz = models.BooleanField(default=False)


class PropertyLocation(models.Model):
    property = models.OneToOneField(Property, on_delete=models.CASCADE, related_name='location')
    city = models.CharField(max_length=100)
    district = models.CharField(max_length=100, blank=True)
    street = models.CharField(max_length=100, blank=True)
    building_number = models.CharField(max_length=20, blank=True)
    coordinates = gis_models.PointField(srid=4326)
    # Widoczność na publicznej ofercie
    show_exact_location = models.BooleanField(
        default=False,
        help_text="Pokaż dokładny pin na mapie w ofercie publicznej",
    )
    show_street = models.BooleanField(default=True)
    show_building_number = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.city}, {self.street}".strip(" ,")


class PropertyGallery(models.Model):
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name='gallery')
    # Stabilna referencja: s3://bucket/key lub URL lokalnego /media/… (presigned dopiero w API)
    image_url = models.CharField(max_length=1024)
    is_main = models.BooleanField(default=False)
    order_num = models.IntegerField(default=0)
    file_size = models.IntegerField()
    mime_type = models.CharField(max_length=50)
    # Szerokości lekkich wariantów WebP (np. [480, 960, 1600]); pusta = tylko oryginał.
    variants = models.JSONField(default=list, blank=True)
    # Kopia ze znakiem wodnym (osobny plik na S3; oryginał zostaje nietknięty).
    # Warianty WebP kopii mają te same szerokości co `variants`.
    watermark_url = models.CharField(max_length=1024, blank=True, default="")


class PropertyDocument(models.Model):
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name='documents')
    file_name = models.CharField(max_length=255)
    # Stabilna referencja: s3://bucket/key lub URL lokalnego /media/…
    file_url = models.CharField(max_length=1024)
    category = models.CharField(max_length=50)
    is_public = models.BooleanField(default=False)
    file_size = models.IntegerField()
    mime_type = models.CharField(max_length=50)


class PropertyView(models.Model):
    """
    Anonimowe wyświetlenie oferty na stronie biura (tylko za zgodą analityczną).
    Jedno wyświetlenie na odwiedzającego i dzień; identyfikator jest haszowany,
    więc z bazy nie da się odtworzyć ciasteczka. Dane starsze niż 25 miesięcy są kasowane.
    """

    property = models.ForeignKey(
        Property, on_delete=models.CASCADE, related_name="page_views"
    )
    visitor = models.CharField(max_length=64)
    day = models.DateField()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["property", "visitor", "day"], name="uniq_property_view_per_day"
            )
        ]
        indexes = [models.Index(fields=["property", "day"])]
