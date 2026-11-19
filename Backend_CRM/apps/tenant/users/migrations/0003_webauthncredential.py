from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    """Zachowane w historii — model usunięty w 0004 (rezygnacja z WebAuthn)."""

    dependencies = [
        ("users", "0002_user_phone_photo_charfield"),
    ]

    operations = [
        migrations.CreateModel(
            name="WebAuthnCredential",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                (
                    "credential_id",
                    models.CharField(db_index=True, max_length=512, unique=True),
                ),
                ("public_key", models.TextField()),
                ("sign_count", models.PositiveIntegerField(default=0)),
                ("device_type", models.CharField(blank=True, default="", max_length=32)),
                ("backed_up", models.BooleanField(default=False)),
                ("transports", models.JSONField(blank=True, default=list)),
                ("name", models.CharField(blank=True, default="Passkey", max_length=120)),
                ("aaguid", models.CharField(blank=True, default="", max_length=64)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("last_used_at", models.DateTimeField(blank=True, null=True)),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="webauthn_credentials",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "ordering": ["-created_at"],
            },
        ),
    ]
