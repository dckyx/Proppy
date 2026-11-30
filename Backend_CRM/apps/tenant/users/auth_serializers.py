from rest_framework import serializers

from django.contrib.auth import get_user_model

from apps.tenant.properties.storage import resolve_media_url

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    photo_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "username",
            "first_name",
            "last_name",
            "phone",
            "position",
            "role",
            "photo_url",
            "is_active",
            "is_superuser",
            "must_change_password",
        )
        read_only_fields = fields

    def get_photo_url(self, obj):
        return resolve_media_url(obj.photo_url, private=False)


class ChangePasswordSerializer(serializers.Serializer):
    # pomijane przy wymuszonej zmianie hasła tymczasowego (must_change_password)
    current_password = serializers.CharField(
        write_only=True, required=False, allow_blank=True, default=""
    )
    new_password = serializers.CharField(write_only=True)


class ForgotPasswordSerializer(serializers.Serializer):
    """Pole na adres biura (login) albo nazwę użytkownika."""

    login = serializers.CharField(max_length=254)


class LoginSerializer(serializers.Serializer):
    """Serializer logowania: e-mail albo login i hasło."""

    email = serializers.CharField()
    password = serializers.CharField(write_only=True)
