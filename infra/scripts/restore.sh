#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <path/to/db_YYYYMMDD_HHMMSS.dump> [path/to/media_YYYYMMDD_HHMMSS.tar.gz]"
  exit 1
fi

DB_DUMP="$1"
MEDIA_TAR="${2:-}"

if [ -f .env ]; then
  set -a
  source .env
  set +a
fi

DB_NAME="${POSTGRES_DB:-water_dashboard}"
DB_USER="${POSTGRES_USER:-water_admin}"

echo "[1/2] Restoring PostgreSQL database (${DB_NAME}) from ${DB_DUMP}..."
docker compose exec -T db pg_restore -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists < "${DB_DUMP}"

if [ -n "${MEDIA_TAR}" ]; then
  echo "[2/2] Restoring media files from ${MEDIA_TAR}..."
  docker compose exec -T api tar -xzf - -C /data/media < "${MEDIA_TAR}"
fi

echo "Restore completed successfully."
