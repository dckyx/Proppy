# Backend — Django + django-tenants

API REST (Django REST Framework) dla panelu CRM i wizytówek biur. Każde biuro
ma własny **schemat PostgreSQL** (django-tenants), więc dane różnych biur są od
siebie odizolowane.

## Struktura

```
Backend_CRM/
├── manage.py
├── requirements.txt          zależności (requirements-s3.txt – opcjonalny AWS S3)
├── Dockerfile, docker/       obraz i skrypt startowy (migracje schematów)
├── Backend_CRM/              konfiguracja projektu
│   ├── settings.py           ustawienia, django-tenants, JWT, Celery
│   ├── urls_public.py        routing schematu publicznego (admin platformy)
│   ├── urls_tenant.py        routing biura: /api/public, /api/crm, /api/auth
│   ├── *_middleware.py       rozpoznanie biura po hoście / nagłówku
│   └── celery.py             zadania w tle
└── apps/
    ├── public/agencies/      SHARED_APPS: biura (Agency), domeny, rejestracja
    └── tenant/               TENANT_APPS: dane pojedynczego biura
        ├── users/            użytkownicy, role (admin / agent), logowanie JWT
        ├── crm/              klienci, leady, dopasowania, kalendarz, zadania, umowy
        ├── properties/       oferty, lokalizacja (PostGIS), galeria, dokumenty
        ├── dictionaries/     słowniki: ogrzewanie, media, zabezpieczenia, udogodnienia
        └── operations/       modele (audyt, powiadomienia, wyceny, eksporty) i podział kodu:
            ├── valuation/    wycena z rejestru RCN (rcn.py), raport PDF, widoki wyceny
            ├── exports/      eksport ofert na portale
            ├── notifications/ powiadomienia, e-maile, zdarzenia domenowe, dziennik audytu
            ├── agency/       ustawienia biura, branding, znaki wodne
            └── tasks.py      zadania Celery (wycena, portale, przypomnienia)
```

## Warstwy w aplikacjach

W każdej aplikacji obowiązuje ten sam podział, więc łatwo znaleźć kod:

| Plik | Rola |
|---|---|
| `models.py` | tabele bazy danych |
| `*_serializers.py` | zamiana modeli na JSON i walidacja danych wejściowych |
| `*_views.py` | endpointy (logika żądania) |
| `*_urls.py` | adresy endpointów |
| `matching.py`, `valuation/rcn.py`, `heat.py` | logika biznesowa (dopasowania, wycena, „gorące” oferty) |
| `tasks.py` | zadania Celery (wycena, eksport na portale) |

`api/public/*` – dane dla wizytówek (bez logowania), `api/crm/*` – panel (JWT).

## Uruchomienie

Najprościej z katalogu głównego projektu: `docker compose up --build`
(PostGIS, Redis, backend, Celery i frontend). Dane demo:

```bash
docker compose exec backend python manage.py seed_demo_tenant
```

## Zdjęcia galerii

Przy wgrywaniu zdjęcie jest normalizowane do zwykłego sRGB (bez HDR i EXIF), oryginał
ograniczany do 2400 px, a obok powstają lekkie warianty WebP (480 / 960 / 1600 px).
API zwraca `thumb_url`, `url` i `srcset`, z których korzysta frontend. Adresy zdjęć są
zapamiętywane w Redisie, więc przeglądarka może trzymać je w pamięci podręcznej.

Zdjęcia dodane przed optymalizacją uzupełnia (bez ruszania oryginałów) polecenie:

```bash
docker compose exec backend python manage.py optimize_gallery --dry-run   # tylko policz
docker compose exec backend python manage.py optimize_gallery
```

