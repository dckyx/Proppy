"""
Ustawienia Django projektu Backend_CRM.

Wygenerowane przez django-admin (Django 6.0.3).
Dokumentacja: https://docs.djangoproject.com/en/6.0/topics/settings/
"""

from pathlib import Path
import os

# Katalog główny projektu (Backend_CRM/)
BASE_DIR = Path(__file__).resolve().parent.parent


# Ustawienia startowe — nie używaj w produkcji bez zmian
# https://docs.djangoproject.com/en/6.0/howto/deployment/checklist/

# UWAGA: trzymaj SECRET_KEY w tajemnicy w produkcji (Docker: SECRET_KEY w .env)
SECRET_KEY = os.environ.get(
    "SECRET_KEY",
    "django-insecure-4k@v2g!fx73q7+iua(@vw%tfz7c4a$%xjt671ck1tjgv@6&5+q",
)

# UWAGA: w produkcji ustaw DEBUG = False (Docker: DEBUG=0)
DEBUG = os.environ.get("DEBUG", "1").lower() in {"1", "true", "yes"}

ALLOWED_HOSTS = [
    h.strip()
    for h in os.environ.get("ALLOWED_HOSTS", "*" if DEBUG else "").split(",")
    if h.strip()
]

_INSECURE_KEY_PREFIX = "django-insecure-"
if not DEBUG:
    # Produkcja nie wystartuje z kluczami "z repozytorium" ani z otwartą listą hostów.
    if SECRET_KEY.startswith(_INSECURE_KEY_PREFIX) or len(SECRET_KEY) < 40:
        raise RuntimeError("Ustaw własny, długi SECRET_KEY (DEBUG=0).")
    if not ALLOWED_HOSTS or "*" in ALLOWED_HOSTS:
        raise RuntimeError("Ustaw ALLOWED_HOSTS na konkretne domeny (DEBUG=0).")


# Aplikacje

SHARED_APPS = [
    'django_tenants',
    'apps.tenant.users',
    'apps.public.agencies',         # aplikacja do zarządzania biurami publiczny schemat saas

    'django.contrib.admin',
    'django.contrib.contenttypes',
    'django.contrib.auth',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'django.contrib.gis',
]
TENANT_APPS = [                         # aplikacje specyficzne dla tenantów
    'django.contrib.contenttypes',
    'django.contrib.auth',
    'django.contrib.sessions',
    'django.contrib.admin',  # needed so platform/tenant admin can manage tenant data
    'django.contrib.gis',
    'rest_framework',
    'apps.tenant.users',
    'apps.tenant.properties',
    'apps.tenant.crm',
    'apps.tenant.operations',
    'apps.tenant.dictionaries'
]

INSTALLED_APPS = list(SHARED_APPS) + [app for app in TENANT_APPS if app not in SHARED_APPS]

MIDDLEWARE = [
    'Backend_CRM.tenant_host_middleware.TenantHostHeaderMiddleware',
    'django_tenants.middleware.main.TenantMainMiddleware',
    'Backend_CRM.suspended_middleware.SuspendedTenantMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    # Po auth: superużytkownik publiczny może przełączyć się na dowolny tenant
    'Backend_CRM.platform_tenant_middleware.PlatformTenantAccessMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

DATABASE_ROUTERS = (
    'django_tenants.routers.TenantSyncRouter',
)

ROOT_URLCONF = 'Backend_CRM.urls_tenant'
PUBLIC_SCHEMA_URLCONF = 'Backend_CRM.urls_public'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates']
        ,
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
                'Backend_CRM.context_processors.platform_tenant',
            ],
        },
    },
]

WSGI_APPLICATION = 'Backend_CRM.wsgi.application'


# Baza danych
# https://docs.djangoproject.com/en/6.0/ref/settings/#databases

DATABASES = {
    "default": {
        "ENGINE": "django_tenants.postgresql_backend",
        "NAME": os.environ.get("POSTGRES_DB", "crm_db"),
        "USER": os.environ.get("POSTGRES_USER", "crm_user"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "crm_pass"),
        # Lokalnie: 127.0.0.1:5433; w Docker Compose: db:5432
        "HOST": os.environ.get("POSTGRES_HOST", "127.0.0.1"),
        "PORT": os.environ.get("POSTGRES_PORT", "5433"),
        # Połączenie z bazą żyje chwilę między żądaniami (bez tego każde żądanie
        # otwiera nowe: ok. 50 ms narzutu). Health check odrzuca zerwane połączenia.
        "CONN_MAX_AGE": int(os.environ.get("DB_CONN_MAX_AGE", "60")),
        "CONN_HEALTH_CHECKS": True,
        # JIT w PostgreSQL potrafi kompilować zapytania po ok. 1,5 s przy kilku ms
        # samego wykonania; w aplikacji webowej (krótkie zapytania) jest szkodliwy.
        "OPTIONS": {"options": "-c jit=off"},
    }
}
ORIGINAL_BACKEND = "django.contrib.gis.db.backends.postgis"

# Walidacja haseł
# https://docs.djangoproject.com/en/6.0/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Język i czas
# https://docs.djangoproject.com/en/6.0/topics/i18n/

LANGUAGE_CODE = 'en-us'

TIME_ZONE = 'UTC'

USE_I18N = True

USE_TZ = True


# Pliki statyczne (CSS, JS, obrazy)
# https://docs.djangoproject.com/en/6.0/howto/static-files/

STATIC_URL = '/static/'

# Pliki lokalnie (galeria/dokumenty). Opcjonalnie MinIO/S3 przez AWS_* / MINIO_*.
# Bucket domyślnie prywatny (AWS_S3_PRIVATE=true) — API wystawia presigned URL.
MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'
MEDIA_PUBLIC_BASE = os.environ.get('MEDIA_PUBLIC_BASE', '')
MEDIA_GALLERY_MAX_BYTES = int(os.environ.get('MEDIA_GALLERY_MAX_BYTES', 10 * 1024 * 1024))
MEDIA_DOCUMENT_MAX_BYTES = int(os.environ.get('MEDIA_DOCUMENT_MAX_BYTES', 25 * 1024 * 1024))
MEDIA_PUBLIC_URL_TTL = int(os.environ.get('MEDIA_PUBLIC_URL_TTL', 6 * 24 * 3600))
MEDIA_PRIVATE_URL_TTL = int(os.environ.get('MEDIA_PRIVATE_URL_TTL', 300))

TENANT_MODEL = "agencies.Agency"
TENANT_DOMAIN_MODEL = "agencies.Domain"


# GeoDjango — macOS Homebrew albo ścieżki z env (Docker Linux zwykle autodetekcja).
_gdal = os.environ.get("GDAL_LIBRARY_PATH")
_geos = os.environ.get("GEOS_LIBRARY_PATH")
if _gdal:
    GDAL_LIBRARY_PATH = _gdal
elif Path("/opt/homebrew/lib/libgdal.dylib").exists():
    GDAL_LIBRARY_PATH = "/opt/homebrew/lib/libgdal.dylib"
if _geos:
    GEOS_LIBRARY_PATH = _geos
elif Path("/opt/homebrew/lib/libgeos_c.dylib").exists():
    GEOS_LIBRARY_PATH = "/opt/homebrew/lib/libgeos_c.dylib"

AUTH_USER_MODEL = 'users.User'

AUTHENTICATION_BACKENDS = [
    # Najpierw użytkownicy bieżącego schematu, potem superużytkownicy publiczni
    'apps.tenant.users.backends.PublicSuperuserBackend',
]

SHOW_PUBLIC_IF_NO_TENANT_FOUND = True

# Schematy rozszerzenia PostGIS — nie traktuj jako tenantów biur
RESERVED_TENANT_SCHEMA_NAMES = (
    'tiger',
    'tiger_data',
    'topology',
    'public',
)

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'apps.tenant.users.tokens.PasswordAwareJWTAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',  # publiczne widoki ustawiają permission_classes = [] jawnie
    ],
    'UNAUTHENTICATED_USER': None,
}

from datetime import timedelta  # noqa: E402

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=30),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': False,
    'AUTH_HEADER_TYPES': ('Bearer',),
}

# Poczta: domyślnie wiadomości trafiają na konsolę (rozwój). Na produkcji ustaw
# EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend i dane serwera SMTP.
EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend"
)
EMAIL_HOST = os.environ.get("EMAIL_HOST", "localhost")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "25"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "0").lower() in {"1", "true", "yes"}
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "Proppy CRM <no-reply@localhost>")

# Celery — wycena / async jobs
# Bez Redis workera: ALWAYS_EAGER uruchamia task w request (thesis-simple).
CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://127.0.0.1:6379/0")
CELERY_RESULT_BACKEND = os.environ.get("CELERY_RESULT_BACKEND", CELERY_BROKER_URL)
CELERY_TASK_ALWAYS_EAGER = os.environ.get(
    "CELERY_TASK_ALWAYS_EAGER",
    "1" if DEBUG else "0",
).lower() in {"1", "true", "yes"}
CELERY_TASK_EAGER_PROPAGATES = True
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TIMEZONE = TIME_ZONE
# Przypomnienia o spotkaniach (worker uruchamiany z -B, czyli z wbudowanym beatem)
CELERY_BEAT_SCHEDULE = {
    "appointment-reminders": {
        "task": "operations.send_appointment_reminders",
        "schedule": 300.0,
    },
}

# Adres klienta z nagłówka X-Client-IP (ustawia go frontend); wyłącz, jeśli Django jest wystawiony wprost
TRUST_CLIENT_IP_HEADER = os.environ.get("TRUST_CLIENT_IP_HEADER", "1").lower() in {"1", "true", "yes"}

# Cloudflare Turnstile (CAPTCHA): klucz tajny; puste = weryfikacja wyłączona
TURNSTILE_SECRET_KEY = os.environ.get("TURNSTILE_SECRET_KEY", "")

# Panel administratora platformy (login + hasło + odcisk palca)
# WebAuthn: identyfikator strony (domena główna bez portu) i dozwolone originy przeglądarki
PLATFORM_RP_ID = os.environ.get("PLATFORM_RP_ID", "localhost")
PLATFORM_ORIGINS = [
    o.strip() for o in os.environ.get("PLATFORM_ORIGINS", "http://localhost:3000").split(",") if o.strip()
]
PLATFORM_SESSION_MINUTES = int(os.environ.get("PLATFORM_SESSION_MINUTES", "30"))
# Host bez portu doklejany do slugów domen tenantów (np. moje-biuro.localhost)
PLATFORM_TENANT_ROOT = os.environ.get("PLATFORM_TENANT_ROOT", "localhost")


# Cache aplikacji (m.in. zapamiętane adresy zdjęć). W Dockerze — ta sama instancja Redis
# co dla Celery, ale w osobnej bazie (1); bez Redisa — pamięć procesu.
_REDIS_URL = os.environ.get('CELERY_BROKER_URL', '')
if _REDIS_URL.startswith('redis'):
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': _REDIS_URL.rsplit('/', 1)[0] + '/1',
        }
    }


# Nagłówki i ciasteczka zabezpieczające (tylko poza trybem deweloperskim)
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = os.environ.get("SECURE_SSL_REDIRECT", "1").lower() in {"1", "true", "yes"}
    SECURE_HSTS_SECONDS = 60 * 60 * 24 * 180
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
