"""
Logowanie superużytkowników platformy ze schematu publicznego w adminie
tenanta; kopia konta w bieżącym schemacie (id użytkownika sesji musi się zgadzać).
"""

from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend
from django.db import connection
from django_tenants.utils import get_public_schema_name, schema_context

from .platform_sync import snapshot_user, upsert_superuser_in_schema


class PublicSuperuserBackend(ModelBackend):
    """
    1. Zwykłe logowanie w bieżącym schemacie (agenci biura / użytkownicy lokalni).
    2. Gdy się nie uda — schemat publiczny (is_superuser), synchronizacja
       do tenanta i zwrot kopii w bieżącym schemacie.
    """

    def authenticate(self, request, username=None, password=None, **kwargs):
        UserModel = get_user_model()
        if username is None:
            username = kwargs.get(UserModel.USERNAME_FIELD)

        # Standardowa ścieżka: użytkownik już jest w tym schemacie
        user = super().authenticate(
            request, username=username, password=password, **kwargs
        )
        if user is not None:
            return user

        if not username or password is None:
            return None

        public = get_public_schema_name()
        current = connection.schema_name
        if current == public:
            return None

        with schema_context(public):
            try:
                public_user = UserModel._default_manager.get_by_natural_key(username)
            except UserModel.DoesNotExist:
                return None

            if not public_user.check_password(password):
                return None
            if not self.user_can_authenticate(public_user):
                return None
            if not public_user.is_superuser:
                return None

            snap = snapshot_user(public_user)

        upsert_superuser_in_schema(current, snap)

        with schema_context(current):
            try:
                return UserModel._default_manager.get_by_natural_key(username)
            except UserModel.DoesNotExist:
                return None
