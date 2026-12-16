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


---

## [2026-12-16] — v2.1 Full UX/UI Revamp, GIS Explorer, Tambon Fact Sheets & Admin Portal

### Completed / ดำเนินการแล้ว
- **Clean Civic-Tech Light Design System (`IBM Plex Sans Thai` + `lucide-react`):**
  - ออกแบบระบบสีและ Typography ใหม่ด้วยพื้นหลังสีขาว/เทาอ่อน (`slate-50`), หัวข้อสีน้ำเงินกรมท่า (`#0B3954`), เส้นขอบบางคมชัด (`1px solid #E2E8F0`), ตัวเลขแบบ `tabular-nums`, และเปลี่ยนมาใช้ไอคอนเวกเตอร์ `lucide-react` ทั้งระบบ
  - ปรับปรุงแถบนำทางด้านบน (`AppHeader.tsx`) ให้กระชับ (`64px`), รองรับมือถือ, และผูกตัวกรองพื้นที่กับ **URL Query Parameters** (`?province=...&district=...&subdistrict=...&type=...`) เพื่อให้แชร์ลิงก์หรือรีเฟรชหน้าเว็บได้โดยไม่หลุดตัวกรอง
- **Executive Overview Dashboard (`/`) & Project Bank (`/water-management`):**
  - เพิ่มการ์ด KPI 4 ช่อง (แหล่งน้ำทั้งหมด + % GPS, ปริมาณกักเก็บน้ำรวม, จุดปัญหาด้านน้ำ + ครัวเรือนกระทบ, ธนาคารโครงการ + งบประมาณ)
  - เพิ่ม **Slide-over Detail Drawer** (`WaterSourceDrawer.tsx`, `ProjectDetailDrawer.tsx`) พร้อมขยายภาพเต็มจอ (Lightbox), ลิงก์นำทาง Google Maps, ข้อมูลเชิงลึกจาก CK003–CK007, และรายการโครงการในตำบลเดียวกัน
  - เพิ่ม **Interactive Cross-Filtering** บนกราฟประเภทแหล่งน้ำ/ยุทธศาสตร์/ปีงบประมาณ, ตารางค้นหาและเรียงลำดับได้ (`WaterSourcesTable.tsx`), ปุ่มส่งออก **Excel (`.xlsx`) และ CSV** ฝั่งเซิร์ฟเวอร์ (`/api/v1/export/*`)
  - อัปเกรดหน้าธนาคารโครงการให้สลับดูยุทธศาสตร์แบบ **จำนวนโครงการ vs. งบประมาณ**, เพิ่มกราฟงบประมาณรายปีงบประมาณ, และจัดอันดับหน่วยงานรับผิดชอบหลัก (Top Agencies)
- **Full-Screen GIS Explorer (`/map`):**
  - สร้างพื้นที่ทำงานแผนที่เต็มหน้าจอพร้อมแถบควบคุมชั้นข้อมูลแบบพับเก็บได้: เปิด/ปิด **แหล่งน้ำ**, **จุดปัญหาด้านน้ำ (CK002)**, **ธนาคารโครงการ**, และ **Choropleth Heatmap รายตำบล** (ปริมาณกักเก็บ / จำนวนปัญหา / งบประมาณโครงการ) พร้อมคลิกพื้นที่ตำบลเพื่อเปิดรายงานสรุป 1 หน้า
- **Tambon Directory & Printable Fact Sheet (`/tambon` & `/tambon/:id`):**
  - หน้าเปรียบเทียบและจัดอันดับทุกตำบลตามความจุกักเก็บ จุดปัญหา และงบประมาณโครงการ
  - หน้ารายงานสรุประดับตำบล 1 หน้า (แผนที่รวม, 6 KPI, กราฟ, ตารางรายหมู่บ้านพร้อมข้อมูลพื้นฐาน CK008–CK009, บัญชีโครงการและปัญหา) พร้อมปุ่ม **พิมพ์รายงาน / บันทึก PDF (`@media print`)**
- **Admin Portal (`/admin`) & Staff Authentication:**
  - เพิ่มตาราง `users` (`20261216000000_add_users`), ระบบยืนยันตัวตน HMAC-SHA256 JWT (`/api/v1/auth/login`), และสร้างบัญชีผู้ดูแลเริ่มต้นจาก `.env` (`ADMIN_USERNAME` / `ADMIN_PASSWORD`)
  - พัฒนาเครื่องมือจัดการข้อมูลครบวงจรผ่านเว็บ: **นำเข้าไฟล์ Excel CK แบบ Dry-Run / Commit**, **CRUD แหล่งน้ำและโครงการพร้อมอัปโหลดภาพถ่ายเก็บในเซิร์ฟเวอร์**, **ประวัติการนำเข้า (`import_batches`)**, และ **หน้าตรวจสอบคุณภาพข้อมูล (Data Quality Monitor)** สำหรับแก้รายการที่ขาด GPS หรือลิงก์รูปภาพผิดพลาด


---

## [2026-12-16] — v2.2 Mobile-First Field Data Collection, RBAC & Admin Review Workflow

### Completed / ดำเนินการแล้ว
- **Role-Based Access Control (`ADMIN` / `OFFICER`) & Staging Schema:**
  - เพิ่มคอลัมน์ `users.subdistrict_id` และตาราง `field_submissions` + `submission_reviews` (`20261216010000_field_collection_rbac`)
  - บังคับสิทธิ์ระดับ Backend (`auth.ts`, `field.ts`): เจ้าหน้าที่เก็บข้อมูล (`OFFICER`) เข้าถึงและส่งข้อมูลได้เฉพาะตำบลที่รับผิดชอบเท่านั้น และไม่สามารถเรียกใช้ `/api/v1/admin/*` ได้ (`403 Forbidden`)
- **Mobile-First Field App (`/field`, `FieldPortal.tsx`):**
  - รองรับการส่งข้อมูลทั้ง **แหล่งน้ำ (`WATER_SOURCE`)**, **จุดปัญหาด้านน้ำ (`WATER_PROBLEM`)**, และ **โครงการ (`PROJECT`)** ทั้งการเพิ่มใหม่ (`CREATE`) และแจ้งแก้ไขข้อมูลเดิมในตำบล (`UPDATE`)
  - ลดภาระเจ้าหน้าที่: ล็อกจังหวัด/อำเภอ/ตำบลอัตโนมัติ, แสดงปุ่มหมู่บ้านในตำบล (`หมู่ 1..N`), ถ่ายภาพจากกล้องมือถือพร้อมย่อขนาดภาพอัตโนมัติ (`imageCompress.ts`), จับพิกัด GPS + ปักหมุดบนแผนที่ขอบเขตตำบล (`GpsPinPicker.tsx`), คำนวณปริมาตร ก×ย×ล อัตโนมัติ, และบันทึกร่างอัตโนมัติในเครื่อง (`localStorage`)
  - แถบแจ้งเตือนรายการที่แอดมินส่งกลับให้แก้ไข (`NEEDS_REVISION`) พร้อมหมายเหตุและปุ่มแก้ไขส่งใหม่ในคลิกเดียว
- **Admin Review Queue & User Management (`/admin`):**
  - แท็บ **ตรวจสอบข้อมูลภาคสนาม (`ReviewQueueTab.tsx`)**: ตรวจภาพถ่าย ข้อมูล และตรวจสอบพิกัดด้วย PostGIS `ST_Contains` ว่าอยู่ในเขตตำบลหรือไม่ พร้อมปุ่ม **อนุมัติและเผยแพร่**, **ส่งกลับแก้ไข** (พร้อมตัวเลือกเหตุผลด่วน), และ **ไม่อนุมัติ**
  - แท็บ **ผู้ใช้งานและสิทธิ์ (`UserManagementTab.tsx`)**: สร้าง/ปิดใช้งานบัญชีเจ้าหน้าที่, กำหนดตำบลรับผิดชอบ, และรีเซ็ตรหัสผ่าน


---

## [2026-12-16] — v2.2.1 Map & Mobile Polish, PostGIS GPS Audit & In-Platform User Guide

### Completed / ดำเนินการแล้ว
- **Map Clustering & Bounding-Box Zoom Overhaul (`OverviewMap.tsx`, `ProjectMap.tsx`, `MapExplorer.tsx`):**
  - จัดกลุ่มหมุดแบบ 1 กลุ่มต่อ 1 ตำบล พร้อมสีแยกความหนาแน่น 5 ระดับ และแยกสีแหล่งน้ำ 10 ประเภทมาตรฐานครบถ้วน
  - คลิกกลุ่มตำบล 1 ครั้ง ซูมเข้าสู่ขอบเขต Polygon ตำบลด้วยระยะ Buffer รอบด้าน และแยกแสดงหมุดทั้งหมดทันทีโดยไม่ขึ้นกับระดับซูม (แก้ปัญหาคลิกซ้ำซ้อนและตำบลขนาดใหญ่) พร้อมปุ่ม **ซูมออกภาพรวม**
  - ปรับขนาดวงกลมกลุ่มและมุมมองตารางเป็นแบบ Card List บนหน้าจอมือถือ (รวมถึงเมนู Overlay, แถบ GIS พับเก็บอัตโนมัติบนมือถือ, และหน่วยความจุบนการ์ดรายตำบล)
- **PostGIS GPS Audit & Live Admin Correction Tracker (`DATA_QUALITY_GPS_AUDIT.md`, `admin.ts`, `AdminPortal.tsx`):**
  - ตรวจสอบพิกัดทั้ง 4,655 รายการเทียบกับขอบเขตตำบล PostGIS และแก้ไขอัตโนมัติ **56 รายการ** ที่กรอกแบบองศา-ลิปดา (`DD.MMSS`) หรือพิมพ์จุดทศนิยมผิด (รวมถึงโครงการทั้งหมด 10 รายการใน ต.โนนสะอาด)
  - เพิ่มหมวด **พิกัดนอกเขตตำบล (> 5 กม.)** พร้อมป้ายแจ้งเตือนสีแดง, ลิงก์ Google Maps และปุ่มแก้ไขพิกัดด่วน (`PATCH /api/v1/admin/coords/:entityType/:id`) ในหน้า `/admin` เพื่อติดตามอีก 14 รายการที่ต้องให้เจ้าหน้าที่ตรวจสอบ
- **In-Platform Thai User Guide (`/guide`, `UserGuide.tsx`):**
  - สร้างหน้าคู่มือการใช้งานภาษาไทยบนแพลตฟอร์ม แยก 4 บทบาท (**ผู้บริหาร**, **นักวิเคราะห์/ผู้ใช้ทั่วไป**, **เจ้าหน้าที่ภาคสนาม**, **ผู้ดูแลระบบ**) พร้อมภาพหน้าจอจริงจากระบบ (คลิกขยายภาพได้), ปุ่มลัดไปยังแต่ละเมนู, คำถามที่พบบ่อย (FAQ), และปุ่ม **พิมพ์คู่มือ / PDF**
  - เพิ่มปุ่ม **คู่มือ** ในแถบนำทางหลัก (`AppHeader.tsx`) และปุ่มลัดเข้าคู่มือเฉพาะบทบาทในหน้า `/field` และ `/admin`
