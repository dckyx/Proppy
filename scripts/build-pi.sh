#!/usr/bin/env bash
# Buduje obrazy arm64 dla Raspberry Pi na Macu i pakuje je do wysyłki (bez rejestru).
#
#   scripts/build-pi.sh twoja-domena.pl [backend|frontend|all]
#
# Wynik w dist-pi/: proppy-images.tar.gz (obrazy) i pliki compose oraz .env.prod.example.
# Wyślij cały katalog na Pi (scp), potem na Pi wykonaj kroki z dist-pi/WDROZENIE.txt.
set -euo pipefail

DOMAIN="${1:?podaj domenę, np. scripts/build-pi.sh twoja-domena.pl}"
WHAT="${2:-all}"
cd "$(dirname "$0")/.."
OUT=dist-pi
mkdir -p "$OUT"

if [[ "$WHAT" == "all" || "$WHAT" == "backend" ]]; then
  docker buildx build --platform linux/arm64 --load -t proppy-backend:pi ./Backend_CRM
fi
if [[ "$WHAT" == "all" || "$WHAT" == "frontend" ]]; then
  # NEXT_PUBLIC_* są wbijane przy budowaniu, więc zmiana domeny oznacza przebudowę tego obrazu.
  docker buildx build --platform linux/arm64 --load -t proppy-frontend:pi \
    --build-arg NEXT_PUBLIC_API_URL="https://${DOMAIN}" \
    --build-arg NEXT_PUBLIC_ROOT_DOMAIN="${DOMAIN}" \
    --build-arg NEXT_PUBLIC_TENANT_HEADER=X-Tenant-Host \
    --build-arg NEXT_PUBLIC_TURNSTILE_SITE_KEY="${NEXT_PUBLIC_TURNSTILE_SITE_KEY:-}" \
    --build-arg NEXT_PUBLIC_CLARITY_ID="${NEXT_PUBLIC_CLARITY_ID:-}" \
    ./Frontend_CRM
fi

if [[ "$WHAT" == "all" ]]; then
  echo "Pakowanie obrazów (to chwilę trwa)…"
  docker save proppy-backend:pi proppy-frontend:pi | gzip > "$OUT/proppy-images.tar.gz"
  cp docker-compose.prod.yml docker-compose.pi.yml docker-compose.pi-images.yml docker-compose.pi-seccomp.yml .env.prod.example "$OUT/"
  cat > "$OUT/WDROZENIE.txt" <<TXT
Na Raspberry Pi (64-bit, Docker zainstalowany) w katalogu z tymi plikami:

  gunzip -c proppy-images.tar.gz | docker load
  cp .env.prod.example .env.prod          # uzupełnij: DOMAIN=${DOMAIN}, SECRET_KEY, POSTGRES_PASSWORD, TUNNEL_TOKEN ...
  export COMPOSE_FILE=docker-compose.prod.yml:docker-compose.pi.yml:docker-compose.pi-images.yml
  docker compose --env-file .env.prod up -d --no-build
  docker compose --env-file .env.prod logs -f backend      # poczekaj na migracje

Jeśli kontenery padają z kodem 159 (dpkg --print-architecture pokazuje armhf, a uname -m aarch64),
system ma 32-bitowy userland: dodaj plik z wyłączonym seccomp (osłabia izolację; docelowo zainstaluj system 64-bit):
  export DOCKER_DEFAULT_PLATFORM=linux/arm64
  export COMPOSE_FILE=\$COMPOSE_FILE:docker-compose.pi-seccomp.yml
  docker compose --env-file .env.prod up -d --no-build

Konto operatora platformy (potem https://${DOMAIN}/admin):
  docker compose --env-file .env.prod exec backend python manage.py create_platform_admin --username TWOJ_LOGIN

TXT
  ls -lh "$OUT"
fi
