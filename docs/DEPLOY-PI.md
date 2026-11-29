# Wdrożenie demo na Raspberry Pi 4

Dalej obowiązuje [`DEPLOY.md`](DEPLOY.md) (domena w Cloudflare, tunel, `.env.prod`, konto operatora). Tu tylko różnice dla Pi.

## Wymagania
- Pi 4 z **4 GB lub 8 GB** RAM (2 GB się nie zmieści).
- **64-bitowy system** (Raspberry Pi OS 64-bit lub Ubuntu Server). Sprawdź: `uname -m` ma dać `aarch64`.
- **SSD po USB 3** na dane Postgresa. Karta SD nie wytrzyma zapisów.
- Zasilacz 5V/3A i chłodzenie.

## 1. Przygotowanie Pi
```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER      # wyloguj się i zaloguj ponownie
```
Włącz swap 2 GB (potrzebny przy starcie i ewentualnym buildzie):
```bash
sudo dphys-swapfile swapoff
sudo sed -i 's/^CONF_SWAPSIZE=.*/CONF_SWAPSIZE=2048/' /etc/dphys-swapfile
sudo dphys-swapfile setup && sudo dphys-swapfile swapon
```
Docker-owe dane na SSD: zamontuj dysk i ustaw `"data-root": "/mnt/ssd/docker"` w `/etc/docker/daemon.json`.

## 2. Budowanie obrazów

**Wariant A: na Pi (prostszy, wolny).** Pierwszy build Next.js trwa kilkanaście minut.
```bash
git clone <URL-repozytorium> proppy && cd proppy
cp .env.prod.example .env.prod      # uzupełnij
docker compose -f docker-compose.prod.yml -f docker-compose.pi.yml --env-file .env.prod up -d --build
```

**Wariant B: na Macu (szybszy).** Zbuduj obrazy pod arm64 i wyślij do rejestru (np. GHCR), a na Pi zrób `pull`.
```bash
docker buildx build --platform linux/arm64 -t ghcr.io/<login>/proppy-backend:latest  --push ./Backend_CRM
docker buildx build --platform linux/arm64 -t ghcr.io/<login>/proppy-frontend:latest --push \
  --build-arg NEXT_PUBLIC_API_URL=https://twoja-domena.pl \
  --build-arg NEXT_PUBLIC_ROOT_DOMAIN=twoja-domena.pl ./Frontend_CRM
```
Potem w compose podmień `build:` na `image:` dla `backend`, `celery` i `frontend`.

## 3. Sprawdzenie
```bash
docker compose -f docker-compose.prod.yml -f docker-compose.pi.yml ps
docker stats --no-stream      # całość ma mieścić się w ok. 2-3 GB
docker compose -f docker-compose.prod.yml -f docker-compose.pi.yml logs -f backend
```

## Uwagi
- Pi musi być włączony i online, żeby demo działało. Tunel jest wychodzący, więc router nie wymaga przekierowań portów.
- Wyceny RCN (Celery, pandas) będą wolne. Na demo to akceptowalne.
- Backup bazy: `pg_dump` jak w [`DEPLOY.md`](DEPLOY.md), najlepiej na inny nośnik niż SSD z bazą.
