#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
mkdir -p "${BACKUP_DIR}"

if [ -f .env ]; then
  set -a
  source .env
  set +a
fi

DB_NAME="${POSTGRES_DB:-water_dashboard}"
DB_USER="${POSTGRES_USER:-water_admin}"

echo "[1/2] Dumping PostgreSQL + PostGIS database (${DB_NAME})..."
docker compose exec -T db pg_dump -U "${DB_USER}" -Fc "${DB_NAME}" > "${BACKUP_DIR}/db_${TIMESTAMP}.dump"

echo "[2/2] Archiving local media volume..."
docker compose exec -T api tar -czf - -C /data/media . > "${BACKUP_DIR}/media_${TIMESTAMP}.tar.gz"

echo "Backup completed:"
ls -lh "${BACKUP_DIR}/db_${TIMESTAMP}.dump" "${BACKUP_DIR}/media_${TIMESTAMP}.tar.gz"
