# คู่มือการติดตั้งและดูแลระบบเซิร์ฟเวอร์ / Deployment & Operations Runbook

---

## 1. ข้อมูลเซิร์ฟเวอร์หลัก (Current KKU Host Server)

ตรวจสอบเมื่อวันที่: **2026-12-15**

| รายการ / Property | ค่าที่ตรวจพบ / Observed Value |
| :--- | :--- |
| **Host IP** | `10.198.110.47` (KKU Network) |
| **Operating System** | Ubuntu 24.04.1 LTS (Noble Numbat) — `Linux 6.8.0-49-generic x86_64` |
| **CPU / RAM** | 32 Cores / 61 GiB RAM (Swap 4 GiB) |
| **Storage (`/`)** | 785 GiB Total / 745 GiB Available (1% used) |
| **SSH User** | `project` (sudo-enabled, SSH key authorized) |
| **Open Ports** | Port `22` (SSH) only — Ports `80` and `443` are free |
| **Internet Access** | Verified (`github.com` and `download.docker.com` reachable via HTTPS) |

---

## 2. การเตรียมเครื่องเซิร์ฟเวอร์ใหม่ (One-Time Server Prerequisites)

สามารถใช้คำสั่งนี้บนเครื่องเซิร์ฟเวอร์ Ubuntu/Debian เครื่องใดก็ได้ เพื่อเตรียมความพร้อมก่อนรัน Docker Compose:

```bash
# 1. ติดตั้ง Docker Engine และ Docker Compose Plugin (Official Script)
curl -fsSL https://get.docker.com | sudo sh

# 2. เพิ่มสิทธิ์ให้ user ปัจจุบันรัน docker ได้โดยไม่ต้องใช้ sudo
sudo usermod -aG docker $USER

# 3. ออกจากระบบแล้วล็อกอินใหม่ จากนั้นตรวจสอบเวอร์ชัน
docker --version
docker compose version
```

> **คำแนะนำด้านความปลอดภัย (Security Checklist):**
> - เปลี่ยนรหัสผ่านเริ่มต้นของบัญชี `project` (`passwd`)
> - เปิด Firewall (`ufw`) อนุญาตเฉพาะพอร์ต `22`, `80`, `443` (ไม่เปิดพอร์ตฐานข้อมูล `5432` สู่ภายนอก)
> - ปิดการล็อกอิน SSH ด้วยรหัสผ่าน (`PasswordAuthentication no`) เมื่อตั้งค่า SSH Key ครบทุกเครื่องผู้ดูแลแล้ว

---

## 3. การติดตั้งและรันระบบบนเครื่องใดก็ได้ (Portable Docker Deployment)

ระบบประกอบด้วย 3 Container หลักใน [docker-compose.yml](../docker-compose.yml):
- **`db`** (`postgis/postgis:16-3.4-alpine`): ฐานข้อมูล PostgreSQL 16 + PostGIS 3.4 (เชื่อมเฉพาะเครือข่ายภายใน Docker)
- **`api`** (`backend/Dockerfile`): Node.js 22 + Fastify + Prisma API (รัน `prisma migrate deploy` และ seed ข้อมูลอ้างอิงอัตโนมัติเมื่อเริ่มต้น)
- **`web`** (`frontend/Dockerfile`): React + Vite Static Build เสิร์ฟผ่าน Nginx พร้อม Reverse Proxy `/api/*` → `api:4000` และ `/media/*` → volume ภาพถ่าย

```bash
# 1. โคลนโค้ดจาก Git Repository
git clone -b revamp/v2 https://github.com/N-Jaro/Water_Dashboard.git
cd Water_Dashboard

# 2. สร้างไฟล์ตั้งค่าสภาพแวดล้อมและกรอกรหัสผ่านจริง
cp .env.example .env
nano .env

# 3. สร้างและเปิดใช้งานทุกบริการ
docker compose up -d --build

# 4. นำเข้าขอบเขตตำบล PostGIS, ข้อมูลแบบฟอร์ม CK และภาพถ่าย
docker compose exec api npm run import:boundaries
docker compose exec api npm run import:ck -- --input /data/imports --dry-run
docker compose exec api npm run import:ck -- --input /data/imports --commit
docker compose exec api npm run sync:photos
docker compose exec api npm run verify:parity

# 5. (ตัวเลือก) ย้ายข้อมูลเดิมจาก Supabase (ตั้งค่า LEGACY_SUPABASE_URL/KEY ใน .env ก่อน)
docker compose exec api npm run import:supabase -- --commit

# 6. ตรวจสอบสถานะ
docker compose ps
curl http://127.0.0.1/api/v1/health
```

---

## 4. การอัปเดตเวอร์ชัน (Updating the Platform)

```bash
cd Water_Dashboard
git pull origin revamp/v2
docker compose up -d --build
```

---

## 5. การสำรองและกู้คืนข้อมูล (Backup & Disaster Recovery)

ใช้สคริปต์สำเร็จรูปใน `infra/scripts/`:
- **สำรองฐานข้อมูลและภาพถ่าย:**
  ```bash
  ./infra/scripts/backup.sh ./backups
  ```
- **กู้คืนบนเครื่องเดิมหรือเครื่องเซิร์ฟเวอร์ใหม่:**
  ```bash
  ./infra/scripts/restore.sh ./backups/db_YYYYMMDD_HHMMSS.dump ./backups/media_YYYYMMDD_HHMMSS.tar.gz
  ```
