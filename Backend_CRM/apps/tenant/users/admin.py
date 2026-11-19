from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ('username', 'email', 'first_name', 'last_name', 'role', 'is_staff')
    list_filter = ('role', 'is_staff', 'is_active')
    search_fields = ('username', 'first_name', 'last_name', 'email')

    fieldsets = UserAdmin.fieldsets + (
        (
            'Informacje o Agencie',
            {
                'fields': (
                    'role',
                    'phone',
                    'photo_url',
                    'deleted_at',
                    'dashboard_layout',
                ),
            },
        ),
    )