#!/bin/sh
set -e

echo "Waiting for Postgres at ${POSTGRES_HOST:-db}:${POSTGRES_PORT:-5432}..."
python - <<'PY'
import os, socket, time
host = os.environ.get("POSTGRES_HOST", "db")
port = int(os.environ.get("POSTGRES_PORT", "5432"))
deadline = time.time() + 90
while time.time() < deadline:
    try:
        with socket.create_connection((host, port), timeout=2):
            print("Postgres is up.")
            break
    except OSError:
        time.sleep(1)
else:
    raise SystemExit(f"Timeout waiting for {host}:{port}")
PY

if [ "${RUN_MIGRATIONS:-1}" = "1" ]; then
  echo "Running migrate_schemas (shared)..."
  python manage.py migrate_schemas --shared
  echo "Running migrate_schemas (tenants)..."
  python manage.py migrate_schemas
fi

exec "$@"
