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

## AWS S3 (obowiązkowe)

Aplikacja nie zapisuje żadnych plików na dysku. Zdjęcia galerii, dokumenty ofert, pliki umów, logo, zdjęcia
zespołu i raporty PDF wycen trafiają do AWS S3 (klucze `tenants/{schemat}/...`), także w środowisku deweloperskim.
Nie ma wolumenu `media_data` ani serwowania `/media/`.

W pliku `.env` ustaw (wzór w `.env.docker.example`):

```bash
AWS_STORAGE_BUCKET_NAME=nazwa-bucketa
AWS_S3_REGION_NAME=eu-central-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_S3_PRIVATE=true
AWS_S3_SSE=AES256
```

Bez nazwy bucketa i regionu `backend` oraz `celery` nie wystartują i wypiszą czytelny błąd, a próba zapisu pliku
zwróci błąd 503 (nic nie jest zapisywane po cichu na dysk). Bucket powinien być prywatny (blokada dostępu
publicznego), a pliki są udostępniane przez krótkie, podpisane linki (dokumenty prywatne ok. 5 minut,
zdjęcia publiczne do 6 dni). W bazie zostają stałe odwołania `s3://bucket/klucz`. Użytkownik IAM potrzebuje
uprawnień `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` na bucket.

Zmienne `AWS_*` ustawiasz tylko lokalnie w `.env` (plik jest ignorowany przez git).

### Raspberry Pi i produkcja

`docker-compose.prod.yml` (oraz nakładka `docker-compose.pi.yml`) wymagają tych samych zmiennych w `.env.prod`
i też używają zewnętrznego AWS S3. Na Raspberry Pi nie uruchamiamy własnego magazynu obiektów (karta SD i
ograniczona pamięć), więc S3 jest zawsze zewnętrzne.

### Migracja istniejących plików z dysku

Jeśli masz stare dane z lokalnego `MEDIA_ROOT` (odwołania `/media/...`), przenieś je jednorazowo, zanim usuniesz
stary wolumen `media_data`. Polecenie `migrate_media_to_s3` jest jedynym miejscem, które jeszcze czyta dysk:

```bash
# 1) podgląd bez zapisu
docker compose run --rm -v <nazwa_projektu>_media_data:/legacy-media backend   python manage.py migrate_media_to_s3 --media-root /legacy-media --dry-run
# 2) właściwa migracja (kopiuje pliki i warianty WebP, przepisuje odwołania na s3://...)
docker compose run --rm -v <nazwa_projektu>_media_data:/legacy-media backend   python manage.py migrate_media_to_s3 --media-root /legacy-media
# opcje: --schema biuro  (jedno biuro), --delete-source (po sukcesie usuwa skopiowane pliki lokalne)
```

Źródeł nie usuwa bez `--delete-source`; rekordy bez pliku źródłowego zostają bez zmian i są wypisane w
podsumowaniu. Polecenie można uruchamiać wielokrotnie. Dopiero po sprawdzeniu, że zdjęcia i dokumenty się
wyświetlają, usuń stary wolumen (`docker volume rm`). `--from-s3-bucket` kopiuje też obiekty ze starego bucketa
(dane dostępu: `MIGRATE_SRC_AWS_ACCESS_KEY_ID`, `MIGRATE_SRC_AWS_SECRET_ACCESS_KEY`, `MIGRATE_SRC_AWS_REGION`).

### Pliki umów

Do umów można wgrać tylko PDF, JPG i PNG (do 25 MB). PDF z aktywną treścią (`/JavaScript`, `/JS`, `/Launch`,
`/EmbeddedFile`) jest odrzucany. Pobranie, wgranie, podmiana i usunięcie pliku trafiają do dziennika audytu.

Do wdrożenia na serwer służy `docker-compose.prod.yml` (patrz README).
