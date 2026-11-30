"""Serializery ofert: pełna lokalizacja (CRM) i wersja publiczna z ukrywaniem adresu."""

from rest_framework import serializers
from django.utils.text import slugify

from apps.tenant.properties.models import (
    Property,
    PropertyDocument,
    PropertyGallery,
    PropertyLocation,
)
from apps.tenant.dictionaries.models import PropertyMedia
from apps.tenant.properties.site_prefs import (
    apply_public_prefs,
    gallery_image_ref,
    tenant_listing_settings,
)
from apps.tenant.properties.storage import image_urls, resolve_media_url


class PropertyLocationSerializer(serializers.ModelSerializer):
    """Lokalizacja w CRM, czyli pełny adres i współrzędne."""

    coordinates = serializers.SerializerMethodField()

    class Meta:
        model = PropertyLocation
        fields = (
            "city",
            "district",
            "street",
            "building_number",
            "coordinates",
            "show_exact_location",
            "show_street",
            "show_building_number",
        )

    def get_coordinates(self, obj):
        if not obj.coordinates:
            return None
        return {
            "type": "Point",
            "coordinates": [obj.coordinates.x, obj.coordinates.y],
        }


class PublicPropertyLocationSerializer(serializers.ModelSerializer):
    """Lokalizacja publiczna, ukrywa ulicę, numer i pinezkę według ustawień widoczności."""

    coordinates = serializers.SerializerMethodField()
    street = serializers.SerializerMethodField()
    building_number = serializers.SerializerMethodField()

    class Meta:
        model = PropertyLocation
        fields = (
            "city",
            "district",
            "street",
            "building_number",
            "coordinates",
            "show_exact_location",
            "show_street",
            "show_building_number",
        )

    def get_street(self, obj):
        if obj.show_street:
            return obj.street or None
        return None

    def get_building_number(self, obj):
        if obj.show_street and obj.show_building_number:
            return obj.building_number or None
        return None

    def get_coordinates(self, obj):
        if not obj.coordinates:
            return None
        lng, lat = obj.coordinates.x, obj.coordinates.y
        if obj.show_exact_location:
            return {"type": "Point", "coordinates": [lng, lat]}
        # przy ukrytej pinezce zaokrąglamy ją do około 1 km
        return {
            "type": "Point",
            "coordinates": [round(lng, 2), round(lat, 2)],
        }


def main_gallery_item(prop):
    """Zwraca zdjęcie główne oferty (a jak żadne nie jest oznaczone, to pierwsze z galerii)."""
    gallery = list(prop.gallery.all())
    return next((g for g in gallery if g.is_main), gallery[0] if gallery else None)


class PropertyGallerySerializer(serializers.ModelSerializer):
    """`url` to duży wariant, `thumb_url` to miniatura, a `srcset` zawiera wszystkie warianty."""

    url = serializers.SerializerMethodField()
    thumb_url = serializers.SerializerMethodField()
    srcset = serializers.SerializerMethodField()
    alt_text = serializers.SerializerMethodField()

    class Meta:
        model = PropertyGallery
        fields = ("id", "url", "thumb_url", "srcset", "is_main", "order_num", "alt_text")

    def _urls(self, obj) -> dict:
        # adresy liczymy raz na zdjęcie, bo trzy pola korzystają z tego samego wyniku
        if not hasattr(obj, "_image_urls"):
            obj._image_urls = image_urls(obj.image_url, obj.variants)
        return obj._image_urls

    def get_url(self, obj):
        return self._urls(obj)["url"]

    def get_thumb_url(self, obj):
        return self._urls(obj)["thumb_url"]

    def get_srcset(self, obj):
        return self._urls(obj)["srcset"]

    def get_alt_text(self, obj):
        return None


class PublicGallerySerializer(PropertyGallerySerializer):
    """Galeria dla odwiedzających: kopia ze znakiem wodnym, jeśli biuro go używa."""

    def _urls(self, obj) -> dict:
        if not hasattr(obj, "_image_urls"):
            obj._image_urls = image_urls(gallery_image_ref(obj), obj.variants)
        return obj._image_urls


class PropertyDocumentSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    name = serializers.CharField(source="file_name")

    class Meta:
        model = PropertyDocument
        fields = ("id", "url", "name", "category", "is_public")

    def get_url(self, obj):
        # dokumenty publiczne mają dłuższą ważność linku, a prywatne tylko przez CRM
        return resolve_media_url(obj.file_url, private=not obj.is_public)


class PropertyMediaSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source="media_type_id", read_only=True)
    name = serializers.CharField(source="media_type.name", read_only=True)
    location_status_display = serializers.CharField(
        source="get_location_status_display",
        read_only=True,
    )

    class Meta:
        model = PropertyMedia
        fields = (
            "id",
            "name",
            "location_status",
            "location_status_display",
        )


class PropertyListSerializer(serializers.ModelSerializer):
    slug = serializers.SerializerMethodField()
    location = PublicPropertyLocationSerializer(read_only=True)
    gallery = PublicGallerySerializer(many=True, read_only=True)
    main_image_url = serializers.SerializerMethodField()
    main_image_srcset = serializers.SerializerMethodField()
    rooms = serializers.SerializerMethodField()
    description_short = serializers.SerializerMethodField()
    area = serializers.FloatField()
    price = serializers.FloatField()
    price_pln_calculated = serializers.FloatField()
    heat = serializers.SerializerMethodField()
    is_hot = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = (
            "id",
            "property_type",
            "transaction_type",
            "status",
            "title",
            "slug",
            "area",
            "price",
            "currency",
            "price_pln_calculated",
            "location",
            "gallery",
            "main_image_url",
            "main_image_srcset",
            "rooms",
            "description_short",
            "heat",
            "is_hot",
        )

    def to_representation(self, instance):
        data = super().to_representation(instance)
        return apply_public_prefs(data, tenant_listing_settings())

    def get_slug(self, obj):
        base = slugify(obj.title) or "oferta"
        return f"{base}-{obj.id}"

    def get_main_image_url(self, obj):
        """Zwraca średni wariant zdjęcia (ok. 960 px)."""
        main = main_gallery_item(obj)
        return (
            image_urls(gallery_image_ref(main), main.variants)["medium_url"]
            if main
            else None
        )

    def get_main_image_srcset(self, obj):
        main = main_gallery_item(obj)
        return (
            image_urls(gallery_image_ref(main), main.variants)["srcset"] if main else ""
        )

    def get_rooms(self, obj):
        flat = getattr(obj, "propertyflat", None)
        return flat.rooms if flat else None

    def get_description_short(self, obj):
        text = " ".join((obj.description or "").split())
        if len(text) <= 160:
            return text
        return text[:157].rstrip() + "…"

    def get_heat(self, obj):
        from apps.tenant.properties.heat import heat_score

        return heat_score(obj)

    def get_is_hot(self, obj):
        from apps.tenant.properties.heat import is_hot_property

        return is_hot_property(obj)


class PropertyDetailSerializer(PropertyListSerializer):
    description = serializers.CharField()
    documents = serializers.SerializerMethodField()
    agent = serializers.SerializerMethodField()
    flat = serializers.SerializerMethodField()
    house = serializers.SerializerMethodField()
    plot = serializers.SerializerMethodField()
    media = PropertyMediaSerializer(source="media_links", many=True, read_only=True)
    heating = serializers.SerializerMethodField()
    security = serializers.SerializerMethodField()
    features = serializers.SerializerMethodField()

    class Meta(PropertyListSerializer.Meta):
        fields = PropertyListSerializer.Meta.fields + (
            "description",
            "documents",
            "agent",
            "flat",
            "house",
            "plot",
            "media",
            "heating",
            "security",
            "features",
        )

    def get_documents(self, obj):
        docs = obj.documents.filter(is_public=True)
        # publiczne API, tylko dokumenty z is_public
        return PropertyDocumentSerializer(docs, many=True).data

    def get_agent(self, obj):
        agent = obj.agent
        if not agent or agent.deleted_at:
            return None
        return {
            "id": agent.id,
            "first_name": agent.first_name,
            "last_name": agent.last_name,
            "photo_url": resolve_media_url(agent.photo_url, private=False),
            "phone": getattr(agent, "phone", None) or "",
            "email": agent.email,
        }

    def _names(self, manager):
        return list(manager.values_list("name", flat=True))

    def get_heating(self, obj):
        return self._names(obj.heating)

    def get_security(self, obj):
        return self._names(obj.security)

    def get_features(self, obj):
        return self._names(obj.features)

    def get_flat(self, obj):
        flat = getattr(obj, "propertyflat", None)
        if not flat:
            return None
        return {
            "rooms": flat.rooms,
            "floor": flat.floor,
            "total_floors": flat.total_floors,
            "market_type": flat.market_type,
            "finish": flat.finish_condition,
            "build_year": flat.build_year,
            "ownership": flat.ownership_form,
            "rent_admin": float(flat.rent_admin) if flat.rent_admin is not None else None,
            "deposit": float(flat.deposit) if flat.deposit is not None else None,
            "balcony": None,
            "elevator": None,
            "basement": None,
            "parking": None,
        }

    def get_house(self, obj):
        house = getattr(obj, "propertyhouse", None)
        if not house:
            return None
        return {
            "plot_area": float(house.plot_area) if house.plot_area is not None else None,
            "roof": house.roof_type,
            "building_type": house.building_type,
            "recreational": house.is_recreational,
            "floors": house.total_floors,
            "build_year": house.build_year,
            "finish": house.finish_condition,
            "garage": None,
            "basement": None,
        }

    def get_plot(self, obj):
        plot = getattr(obj, "propertyplot", None)
        if not plot:
            return None
        return {
            "plot_type": plot.plot_type,
            "shape": plot.shape,
            "mpzp": "tak" if plot.has_mpzp else None,
            "wz": "tak" if plot.has_wz else None,
            "road_access": plot.road_type,
            "width": float(plot.width) if plot.width is not None else None,
            "length": float(plot.length) if plot.length is not None else None,
            "utilities": PropertyMediaSerializer(obj.media_links.all(), many=True).data,
        }
