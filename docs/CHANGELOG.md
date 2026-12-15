# บันทึกการเปลี่ยนแปลงโครงการ / Project Changelog & Decision Log

All notable architecture decisions, infrastructure changes, and milestones for the **Water Dashboard v2** revamp are recorded here.

---

## [2026-12-15] — Project Kickoff, Audit & Planning (Phase 0)

### Completed / ดำเนินการแล้ว
- **Legacy v1 Audit:** วิเคราะห์โค้ดระบบเดิม (`React 19 + Vite + Supabase + MapLibre GL + Chart.js`) และสรุปจุดอ่อนด้านการดึงข้อมูลทั้งหมดมาประมวลผลฝั่ง Client และการพึ่งพา Google Sheets/Drive
- **Repository Fork & Branching:**
  - แยก Fork ใหม่ที่ `https://github.com/N-Jaro/Water_Dashboard` (`origin`), คงรีโปเดิมเป็น `upstream`
  - สร้างสาขาพัฒนา `revamp/v2` โดยคงสาขา `main` ไว้เป็น v1 เพื่อความปลอดภัย
- **Target Host Server Connected & Audited:**
  - ตั้งค่าการเข้าถึงผ่าน SSH Key ไปยังเซิร์ฟเวอร์ KKU (`10.198.110.47`)
  - ตรวจสอบสเปกเครื่อง: Ubuntu 24.04.1 LTS, 32 CPU Cores, 61 GiB RAM, 745 GiB Free Disk, พอร์ต 80/443 ว่าง, ออกอินเทอร์เน็ตได้
- **Real Tambon CK Workbook Audited:**
  - วิเคราะห์ไฟล์ตัวอย่างจาก 2 แหล่ง (`ตำบลวังสวาบ จ.ขอนแก่น` 20 แท็บ/Epicollect `kc2004` และ `ตำบลน้ำพ่น จ.อุดรธานี` 16 แท็บ/Epicollect `water22`) พบว่าข้อมูล `CK003`–`CK007` จับคู่ `ec5_uuid` ได้ 100% ทั้งสองแหล่ง และบันทึกความแตกต่างระหว่างเทมเพลตลงใน `04-data-migration-guide.md`
  - ตรวจสอบโครงสร้าง SQL ฐานข้อมูลเดิม (Supabase: `water_sources`, `water_problems`, `water_storage`, `project_bank`) และสรุปโครงสร้างฐานข้อมูลใหม่ 5 ชั้น พร้อมตาราง `water_storage_entries` เพื่อรับประกันความตรงกันของตัวเลข KPI 100% และรองรับตัวนำเข้าข้อมูล 2 ทาง (`import:supabase` + `import:ck`)
  - ป้องกันไฟล์ข้อมูลดิบใน `old_data/` ไม่ให้ถูกส่งขึ้น GitHub ผ่าน `.gitignore`
- **Documentation Initialized:** สร้างชุดเอกสารสองภาษา (ไทย/อังกฤษ) ในโฟลเดอร์ `docs/` สำหรับรายงานผู้บริหารและการส่งมอบระบบ

### Architecture Decisions Recorded (ADRs) / มติทางเทคนิค
1. **Single Monorepo (App + Infra):** รวม `frontend/`, `backend/`, `infra/`, และ `docker-compose.yml` ไว้ในรีโปเดียวเพื่อความคล่องตัวในการย้ายไปติดตั้งบนเซิร์ฟเวอร์ใดก็ได้ด้วยคำสั่งเดียว
2. **Backend Stack:** เลือก **Node.js + TypeScript (Fastify + Prisma)** เพื่อให้ใช้ภาษา TypeScript เดียวกันทั้ง Frontend และ Backend
3. **Database & GIS:** เลือก **PostgreSQL 16 + PostGIS** รันภายใน Docker พร้อมพื้นที่จัดเก็บภาพถ่ายบนเครื่องเซิร์ฟเวอร์เอง
4. **v2.0 Priority Scope:** มุ่งเน้นโครงสร้าง Docker ที่เสถียร ฐานข้อมูลกลาง การนำเข้าข้อมูลแบบฟอร์ม CK และการย้าย Frontend มาใช้ Backend API ก่อน; ส่วน **Admin Portal (`/admin`)** และ **Excel/PDF Export** จัดอยู่ในระยะถัดไป (v2.1+)

### Next Steps / ขั้นตอนถัดไป
- ตรวจสอบการติดตั้ง Docker Engine + Docker Compose บนเซิร์ฟเวอร์ `10.198.110.47`
- ปรับโครงสร้าง Monorepo (`frontend/`, `backend/`, `infra/`, `docker-compose.yml`) และเริ่มสร้างฐานข้อมูล + สคริปต์นำเข้าไฟล์ CK

---

## [2026-12-15] — v2.0 Full Self-Hosted Stack Built & Deployed Live on KKU Server (Phases 1–5)

### Completed / ดำเนินการแล้ว
- **Docker Engine Installed & Verified:** ติดตั้ง Docker `29.10.2` และ Docker Compose `v5.8.1` บนเครื่อง `10.198.110.47` พร้อมสิทธิ์รันแบบไม่ต้องใช้ `sudo`
- **Portable Monorepo & Infrastructure Created:**
  - ปรับโครงสร้างเป็น `frontend/`, `backend/`, `infra/nginx/`, `infra/scripts/`, `infra/seed/`, `docker-compose.yml`, `docker-compose.dev.yml`, และ `.env.example`
  - เพิ่มสคริปต์สำรองและกู้คืนข้อมูล (`infra/scripts/backup.sh`, `restore.sh`)
- **PostgreSQL 16 + PostGIS 3.4 Database & Fastify API:**
  - สร้าง Prisma Schema 5 ชั้น + PostGIS Migration (`backend/prisma/migrations/20261215000000_init/migration.sql`) พร้อม GIST Spatial Indexes
  - พัฒนา REST API ครบชุด (`/api/v1/health`, `/filters`, `/dashboard/summary`, `/water-sources`, `/water-sources/geojson`, `/boundaries/geojson`, `/projects`, `/projects/summary`, `/projects/geojson`)
- **Dual Data Migration & Photo Sync Tool Built:**
  - `import:boundaries` — นำเข้าขอบเขตตำบล 90 ตำบลเข้า PostGIS สำเร็จ (0 skipped)
  - `import:ck` — รองรับทั้งเทมเพลต 20 แท็บ และ 16 แท็บ พร้อมโหมด `--dry-run`, `--commit`, และบันทึกคำเตือนลง `import_batches` / `import_issues`
  - `import:supabase` — รองรับการย้ายข้อมูลเดิมทั้งหมดจาก Supabase เข้าสู่ v2
  - `sync:photos` — ดาวน์โหลดภาพจาก Epicollect5 / Google Drive มาเก็บในเซิร์ฟเวอร์พร้อมระบบ Retry เมื่อเจอ HTTP 429
  - `verify:parity` — สรุปยอดตรวจสอบความถูกต้องของข้อมูลรายตำบล
- **Frontend Refactored (No Supabase / No Static GeoJSON):**
  - ลบ `@supabase/supabase-js`, `leaflet`, `react-leaflet`, และไฟล์ mock ที่ไม่ใช้งาน
  - เปลี่ยนไปเรียก `/api/v1/*` พร้อม Server-Side Pagination, Dynamic PostGIS Boundaries และรองรับแผนที่ Esri Satellite / OSM ฟรีเมื่อไม่ได้ใส่ `VITE_MAPTILER_KEY`
- **Performance Upgrade for 3,900+ Points (WebGL Clustering & SQL Aggregation):**
  - อัปเกรด `MapView.tsx` และ `ProjectMap.tsx` จาก HTML DOM Markers (`new maplibregl.Marker()`) เป็น **MapLibre WebGL GeoJSON Clustered Layers (`cluster: true`)** พร้อมสร้าง Popup เฉพาะตอนคลิก — ลดจำนวน DOM node จาก 3,900+ เหลือ 0 เพื่อให้เลื่อน/ซูมแผนที่ลื่นไหลระดับ 60 FPS
  - อัปเกรด `/api/v1/dashboard/summary` ให้คำนวณ KPI และกราฟด้วย PostgreSQL `GROUP BY` / `SUM` / `COUNT` แทนการดึงทุกแถวเข้าหน่วยความจำ Node.js
- **Live Deployment & Verification (`http://10.198.110.47/`):**
  - คอนเทนเนอร์ทั้ง 3 ตัว (`water_dashboard_db`, `water_dashboard_api`, `water_dashboard_web`) ทำงานสถานะ `healthy`
  - นำเข้าข้อมูลแบบฟอร์ม CK ครบทั้ง **89 ตำบล ครอบคลุม 12 จังหวัดภาคอีสาน** (`กาฬสินธุ์`, `ขอนแก่น`, `นครราชสีมา`, `บุรีรัมย์`, `มหาสารคาม`, `ยโสธร`, `ร้อยเอ็ด`, `ศรีสะเกษ`, `สุรินทร์`, `อำนาจเจริญ`, `อุดรธานี`, `อุบลราชธานี`) สำเร็จครบทุกไฟล์ (**0 Failed**) ข้ามไฟล์ทดสอบ `เทสระบบป่าปอ.xlsx` โดยอัตโนมัติ:
    - **แหล่งน้ำ (`water_sources`):** **3,912 แห่ง** (แสดงผลบนแผนที่ด้วย WebGL Clustering ที่ 60 FPS)
    - **รายการเก็บกักน้ำ (`water_storage_entries`):** **4,172 รายการ** (ปริมาณเก็บกักรวม **2,997,097,267.17 ลบ.ม.**)
    - **ปัญหาด้านน้ำ (`CK002`):** **1,176 รายการ** (`น้ำเพื่อการผลิต` 634, `น้ำอุปโภคบริโภค` 381, `น้ำท่วม` 116, `น้ำเสีย` 21, อื่นๆ/คำสะกดย่อย 24)
    - **ธนาคารโครงการ (`Project Bank`):** **347 โครงการ** ปีงบประมาณ 2570–2575 (งบประมาณรวม **1,262,818,254 บาท**)
    - **ขอบเขตตำบล PostGIS:** 90 ตำบล
    - **ภาพถ่ายแหล่งน้ำ:** ซิงก์เก็บลงเครื่องเซิร์ฟเวอร์แล้วกว่า **3,006 ภาพ** (`sync:photos` background worker)
  - ปรับความสอดคล้องของกราฟและตัวกรองให้ตรงกับระบบ v1 (`geoHelper.ts` & `dashboard.ts`):
    - รวมประเภทแหล่งน้ำย่อย (`สระ`/`สระน้ำ`/`หนอง`/`บึง`/`กุด`) เข้าสู่ **10 ประเภทมาตรฐาน** และลบรายการขยะ (`-`, `,`) ออกจากตาราง lookup
    - คำนวณ `storageByType` และ `totalStorage` เฉพาะจาก **`CK003 / CK004 / CK005 / CK007`** (ไม่รวม `CK006` น้ำบาดาล) ตรงตามหลักการของ v1
    - แสดงกราฟปัญหาด้านน้ำเฉพาะ **4 ด้านมาตรฐาน** (`น้ำอุปโภคบริโภค` 381, `น้ำเพื่อการผลิต` 648 รวมคำสะกดผิด `น้ำเพื่อการเกษร` 14 รายการ, `น้ำท่วม` 116, `น้ำเสีย` 21) และตัวกรองยุทธศาสตร์เฉพาะ **5 ยุทธศาสตร์มาตรฐาน**
  - ปรับปรุง `importCk.ts` และ `geoHelper.ts` เพิ่มเติม: รองรับการสแกนโฟลเดอร์ย่อยอัตโนมัติ (Recursive), รองรับชื่อไฟล์แบบย่อ (`ต.`/`อ.`/`จ.`) และ `เทศบาลตำบล`, ข้ามไฟล์ `เทส*`/`test*`, กันข้อมูลซ้ำระหว่าง `Edit_Rawdata` กับ `MANUAL_RECORDS`, เลือกพิกัด GPS ล่าสุดเมื่อมีการแก้ไขซ้ำในคอลัมน์ `AL`, และจัดการ Error รายไฟล์แยกกัน (Fault-Tolerant Batch Import)
  - ทดสอบ HTTP 200 ผ่าน Nginx ครบทุกเส้นทาง (`/`, `/water-management`, `/api/v1/health`, `/api/v1/filters`, `/api/v1/dashboard/summary`, `/media/water-sources/...`)

### Next Steps / ขั้นตอนถัดไป
- Commit และ Push โค้ดสาขา `revamp/v2` ขึ้น GitHub (`https://github.com/N-Jaro/Water_Dashboard`)
- นำเข้าข้อมูลจริงเพิ่มเติมจาก Supabase (`import:supabase`) หรือโฟลเดอร์ไฟล์ Excel ทุกตำบล (`import:ck`)
- ตั้งค่า Cron สำรองข้อมูลอัตโนมัติรายวันด้วย `infra/scripts/backup.sh` และตั้งค่า HTTPS/Domain เมื่อพร้อมเปิดใช้งานจริง
