# Uruchomienie lokalne (Docker)

## Start

```bash
cp .env.docker.example .env   # opcjonalnie
docker compose up --build
```

Po uruchomieniu:

| Co | Adres |
|---|---|
| Platforma i panel CRM (Next.js) | http://localhost:3000 |
| Biuro demo | http://biuro.localhost:3000 |
| API (Django) | http://localhost:8000 |
| PostgreSQL (PostGIS) | localhost:5433 |
| Redis | localhost:6379 |

Przy pierwszym starcie migracje wykonują się same. Dane demo można załadować komendą:

```bash
docker compose exec backend python manage.py seed_demo_tenant
```

Kod z katalogów `Backend_CRM/` i `Frontend_CRM/` jest podpięty jako wolumen, więc zmiany widać od razu, bez przebudowywania obrazów.

## Serwisy

- `db` - baza PostgreSQL z PostGIS,
- `redis` - kolejka dla Celery,
- `backend` - Django (`manage.py runserver`),
- `celery` - zadania w tle (np. wyceny),
- `frontend` - Next.js w trybie deweloperskim.

Pliki (zdjęcia, dokumenty) trafiają do wolumenu `media_data`.

## AWS S3 (opcjonalnie)

Jeśli w pliku `.env` ustawisz poniższe zmienne, pliki będą zapisywane w S3 zamiast na dysku:

```bash
AWS_STORAGE_BUCKET_NAME=nazwa-bucketa
AWS_S3_REGION_NAME=eu-central-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_S3_PRIVATE=true
AWS_S3_SSE=AES256
```

Bucket powinien być prywatny, a pliki są udostępniane przez tymczasowe linki.

Do wdrożenia na serwer służy `docker-compose.prod.yml` (patrz README).
