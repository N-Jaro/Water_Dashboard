# Water Dashboard v2 — ระบบสารสนเทศเพื่อจัดทำแผนน้ำระดับตำบล

Self-hosted, portable Docker Compose platform for subdistrict water resource planning, backed by **PostgreSQL 16 + PostGIS**, **Node.js + TypeScript (Fastify + Prisma)**, **React 19 + Vite + MapLibre GL + Chart.js**, and **Nginx**.

---

## Quick Start (Any Linux Server with Docker)

```bash
git clone -b revamp/v2 https://github.com/N-Jaro/Water_Dashboard.git
cd Water_Dashboard
cp .env.example .env
# Edit .env and set a strong POSTGRES_PASSWORD
docker compose up -d --build
```

Open `http://<server-ip>/` (Water Sources Dashboard) and `http://<server-ip>/water-management` (Project Bank).

---

## Data Migration Commands (Run Inside Docker)

```bash
# 1. Import PostGIS subdistrict boundaries (90 Tambons)
docker compose exec api npm run import:boundaries

# 2. Preview & validate Tambon CK Excel workbooks (dry-run — writes nothing)
docker compose exec api npm run import:ck -- --input /data/imports --dry-run

# 3. Commit validated Tambon CK Excel workbooks into PostgreSQL + PostGIS
docker compose exec api npm run import:ck -- --input /data/imports --commit

# 4. (Optional) Migrate existing records from legacy Supabase (.env LEGACY_SUPABASE_*)
docker compose exec api npm run import:supabase -- --commit

# 5. Download Epicollect5 / Google Drive photos to local server storage
docker compose exec api npm run sync:photos

# 6. Print data parity report across all imported Tambons
docker compose exec api npm run verify:parity
```

---

## Documentation (`docs/`)
- [Management Overview (TH/EN)](docs/01-management-overview.md)
- [Architecture & Database Design (TH/EN)](docs/02-architecture-and-db.md)
- [Deployment & Operations Runbook (TH/EN)](docs/03-deployment-runbook.md)
- [Data Migration Guide (TH/EN)](docs/04-data-migration-guide.md)
- [Changelog & Decision Log](docs/CHANGELOG.md)
