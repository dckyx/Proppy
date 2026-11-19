# Docker — pełny stack DEV (bez MinIO)

## Uruchomienie

```bash
cd /path/to/Inżynierka
cp .env.docker.example .env   # opcjonalnie
docker compose up --build
```

| Usługa | URL |
|---|---|
| SaaS / CRM (Next **dev**) | http://localhost:3000 |
| Tenant WWW/CRM | http://biuro.localhost:3000 |
| Django API (**runserver**) | http://localhost:8000 |
| PostGIS (host) | localhost:5433 |
| Redis (host) | localhost:6379 |

Hot reload: kod `Backend_CRM/` i `Frontend_CRM/` jest montowany z hosta — **nie trzeba przebudowywać** po każdej zmianie UI/API.

Pierwszy start migruje schematy. Signup: http://localhost:3000/saas/signup

## Serwisy

- `db` — PostGIS
- `redis` — broker Celery
- `backend` — `manage.py runserver` + volume `./Backend_CRM`
- `celery` — worker (`ALWAYS_EAGER=0`) + ten sam volume
- `frontend` — `npm run dev` (`Dockerfile.dev`) + volume `./Frontend_CRM`

Media: volume `media_data` (backend + celery).

### Opcjonalnie: AWS S3

Kod (`storage.py`) sam przełącza się na S3, gdy w `.env` są ustawione:

```bash
AWS_STORAGE_BUCKET_NAME=proppy-crm-media
AWS_S3_REGION_NAME=eu-central-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_S3_PRIVATE=true
AWS_S3_SSE=AES256
```

Compose przekazuje je do `backend` i `celery`. Bucket: prywatny + Block Public Access; API wystawia presigned URL.

## Tylko baza (stary workflow)

```bash
cd Backend_CRM && docker compose up -d
# potem lokalnie: runserver + next dev
```
