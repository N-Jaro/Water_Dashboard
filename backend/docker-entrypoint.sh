#!/bin/sh
set -e

echo "[startup] Waiting for PostgreSQL and applying Prisma migrations..."
ATTEMPTS=0
until npx prisma migrate deploy; do
  ATTEMPTS=$((ATTEMPTS + 1))
  if [ "$ATTEMPTS" -ge 15 ]; then
    echo "[startup] Failed to apply Prisma migrations after 15 attempts."
    exit 1
  fi
  echo "[startup] Database not ready yet (attempt $ATTEMPTS/15), retrying in 2s..."
  sleep 2
done

echo "[startup] Ensuring lookup tables are seeded..."
npx tsx src/scripts/seedLookups.ts

echo "[startup] Starting Water Dashboard API..."
exec "$@"
