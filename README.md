# Proppy

Proppy to system CRM dla biur nieruchomości, udostępniany jako usługa. Każde biuro ma własny panel CRM, stronę internetową z ofertami oraz osobną subdomenę. Projekt powstał jako praca inżynierska.

## Funkcje

- zarządzanie ofertami (mieszkania, domy, działki): galeria zdjęć, dokumenty, lokalizacja na mapie,
- klienci, leady ze strony internetowej i umowy pośrednictwa,
- dopasowanie klientów do ofert na podstawie ich wymagań,
- wycena oferty na podstawie cen z Rejestru Cen Nieruchomości (RCN), z raportem w PDF,
- kalendarz spotkań, zadania i powiadomienia,
- edytor strony internetowej biura (moduły, motywy, język polski i angielski),
- panel administratora platformy: zakładanie biur, domeny, biuro demonstracyjne.

## Technologie

| Część | Technologie |
|---|---|
| Frontend | Next.js, TypeScript, Tailwind CSS, Leaflet |
| Backend | Django, Django REST Framework, django-tenants |
| Baza danych | PostgreSQL z rozszerzeniem PostGIS |
| Zadania w tle | Celery, Redis |
| Uruchamianie | Docker Compose, Cloudflare Tunnel |

## Architektura

Aplikacja składa się z dwóch części: frontendu w Next.js i backendu w Django.

- Frontend wybiera widok na podstawie adresu:
  - domena główna: strona platformy,
  - subdomena biura: publiczna strona z ofertami,
  - subdomena biura z `/crm`: panel CRM.
- Przeglądarka nie komunikuje się bezpośrednio z backendem. Zapytania z panelu trafiają do Next.js, który dodaje token logowania (JWT, przechowywany w ciasteczku) i przekazuje je do Django.
- Każde biuro ma osobny schemat w bazie PostgreSQL, dzięki czemu dane biur są od siebie oddzielone.

## Struktura projektu

```
Backend_CRM/    backend w Django
Frontend_CRM/   frontend w Next.js
docs/           dokumentacja uruchamiania i wdrożenia
scripts/        skrypty pomocnicze
```

## Uruchomienie

Wymagany jest Docker z Docker Compose.

```bash
cp .env.docker.example .env
docker compose up --build
```

Plik `.env` jest opcjonalny, bo domyślne wartości wystarczą do pracy lokalnej.

Po uruchomieniu można załadować dane demonstracyjne:

```bash
docker compose exec backend python manage.py seed_demo_tenant
```

Adresy:

- platforma: http://localhost:3000
- biuro demonstracyjne: http://biuro.localhost:3000 (panel CRM pod adresem `/crm`)
- API: http://localhost:8000

## Testy

Testy backendu:

```bash
docker compose exec backend python manage.py test apps.tenant.crm.tests apps.tenant.properties.tests apps.tenant.users.tests apps.tenant.operations.tests apps.public.agencies.tests Backend_CRM.tests --keepdb --parallel 4
```

Testy end-to-end frontendu (wymagają uruchomionego backendu):

```bash
cd Frontend_CRM
npm run test:e2e
```

## Wdrożenie

- serwer produkcyjny: `docker-compose.prod.yml` (ruch przez Cloudflare Tunnel, zmienne w `.env.prod` na podstawie `.env.prod.example`),
- Raspberry Pi: dodatkowo `docker-compose.pi.yml`, a obrazy arm64 buduje skrypt `scripts/build-pi.sh`,
- środowisko deweloperskie i opcjonalny AWS S3: [docs/DOCKER.md](docs/DOCKER.md).

Wartości `NEXT_PUBLIC_*` są zapisywane podczas budowania obrazu, więc po ich zmianie trzeba zbudować go ponownie (`--build`).

Demo:
https://proppy-crm.tech
https://oferty.huubi.dev
