# ภาพรวมโครงการปรับปรุงระบบ / Management Overview (v1 → v2)

**ชื่อโครงการ / Project Name:** ระบบสารสนเทศเพื่อจัดทำแผนน้ำระดับตำบล (Subdistrict Water Plan Information System — Water Dashboard v2)  
**สาขาโค้ด / Repository & Branch:** `https://github.com/N-Jaro/Water_Dashboard` (Branch: `revamp/v2`)  
**เครื่องแม่ข่ายเป้าหมาย / Target Host Server:** KKU Server (`10.198.110.47` — Ubuntu 24.04.1 LTS, 32 CPU Cores, 61 GiB RAM, 745 GiB Free Disk)

---

## 1. ปัญหาของระบบเดิม (v1 Pain Points)

| ด้าน / Area | ปัญหาในระบบเดิม (v1) | ผลกระทบต่อการใช้งาน / Impact |
| :--- | :--- | :--- |
| **แหล่งข้อมูล / Data Source** | ใช้ Google Sheet แยกตำบลละ 1 ไฟล์ (ไฟล์ละ 20 แท็บ: `Raw_data`, `CK001`–`CK011`, `Project Bank`, `EDIT_RAWDATA_OVERRIDES`, `DELETED_RECORDS`) แล้วซิงก์เข้า Supabase | ข้อมูลกระจัดกระจาย ดูแลยากเมื่อเพิ่มจำนวนตำบล เสี่ยงต่อชื่อหมู่บ้านสะกดไม่ตรงกัน และสูตร/Apps Script เสียหายง่าย |
| **การประมวลผล / Performance** | หน้าเว็บดาวน์โหลดข้อมูลทั้งหมดทุกแถว (ทีละ 1,000 แถว) มาคำนวณ KPI กราฟ และตัวกรองบนเบราว์เซอร์ของผู้ใช้ | ช้าลงอย่างมากเมื่อข้อมูลเพิ่มขึ้น และมีการดึงข้อมูลซ้ำซ้อน (`water_sources`, `water_storage`) |
| **รูปภาพและบริการภายนอก / External Dependencies** | พึ่งพา Google Drive, Epicollect5, Supabase Cloud, Vercel | ลิงก์ภาพถ่ายอาจเสียเมื่อสิทธิ์เปลี่ยน และไม่สามารถควบคุมฐานข้อมูล/การสำรองข้อมูลบนเซิร์ฟเวอร์ของหน่วยงานได้เต็มที่ |
| **ความคล่องตัวในการติดตั้ง / Portability** | ยังไม่รองรับการแพ็กเป็น Container เพื่อย้ายไปรันบนเครื่องเซิร์ฟเวอร์ใดก็ได้ | ติดตั้งใหม่บนเครื่องอื่นได้ยาก ต้องตั้งค่าหลายบริการแยกกัน |

---

## 2. เป้าหมายและสถาปัตยกรรมระบบใหม่ (v2 Solution)

ระบบเวอร์ชัน 2 ปรับโครงสร้างเป็น **Self-Hosted Portable Platform** ที่ทำงานทั้งหมดภายใน **Docker Compose** สามารถย้ายไปติดตั้งบนเซิร์ฟเวอร์ Linux เครื่องใดก็ได้ด้วยคำสั่งเดียว (`docker compose up -d --build`)

### สิ่งที่เปลี่ยนแปลงหลัก (Key Upgrades)
1. **ฐานข้อมูลกลางของตนเอง (Self-Hosted PostgreSQL 16 + PostGIS):**
   - รวมข้อมูลทุกตำบลไว้ในฐานข้อมูลเชิงสัมพันธ์และภูมิสารสนเทศ (GIS) เดียว รองรับพิกัดแหล่งน้ำและขอบเขตตำบลอย่างเป็นระบบ
   - แทนที่แท็บช่วยแก้ข้อมูล (`EDIT_RAWDATA_OVERRIDES`, `DELETED_RECORDS`) ด้วยโครงสร้างตารางมาตรฐาน, Soft Delete และระบบบันทึกประวัติการแก้ไข
2. **Backend API ประสิทธิภาพสูง (Node.js + TypeScript — Fastify + Prisma):**
   - ย้ายการกรองข้อมูล (จังหวัด/อำเภอ/ตำบล/ประเภท/ปีงบประมาณ/ยุทธศาสตร์) การคำนวณ KPI และการจัดหน้าตารางมาทำงานฝั่งเซิร์ฟเวอร์
   - รองรับชุดสคริปต์นำเข้าไฟล์ Excel แบบฟอร์ม CK (`CK001`–`CK011` + `Raw_data` + `Project Bank`) เข้าสู่ฐานข้อมูลโดยตรง
3. **จัดเก็บภาพถ่ายบนเซิร์ฟเวอร์เอง (Local Photo Storage via Nginx):**
   - ดาวน์โหลดและจัดเก็บรูปภาพแหล่งน้ำจาก Epicollect5 / Google Drive ไว้บนดิสก์ของเซิร์ฟเวอร์ (745 GiB) พร้อมให้บริการผ่าน Nginx เพื่อความเสถียรระยะยาว
4. **คงประสบการณ์หน้าเว็บเดิมและเพิ่มความเสถียร (React + TypeScript + MapLibre GL + Chart.js):**
   - หน้า Dashboard แหล่งน้ำ (`/`) และหน้าการบริหารจัดการน้ำ (`/water-management`) ยังคงใช้งานได้เหมือนเดิมแต่โหลดเร็วขึ้น มี Loading/Error State และรองรับจุดพิกัดจำนวนมากบนแผนที่

---

## 3. ขอบเขตงานและแผนการดำเนินงาน (Scope & Roadmap)

### ระยะหลัก (Core Priority — v2.0)
- [x] **Phase 0:** ตรวจสอบระบบเดิม (v1), สร้าง Fork & Branch `revamp/v2`, เชื่อมต่อและตรวจสอบสเปกเซิร์ฟเวอร์ KKU (`10.198.110.47`), วิเคราะห์โครงสร้างไฟล์ Excel แบบฟอร์ม CK จริง 2 แหล่ง (`old_data/`) และโครงสร้าง SQL ของ Supabase เดิม
- [x] **Phase 1:** ติดตั้ง Docker Engine (`29.10.2`) + Compose (`v5.8.1`) บนเครื่องเซิร์ฟเวอร์ และปรับโครงสร้าง Monorepo (`frontend/`, `backend/`, `infra/`, `docker-compose.yml`)
- [x] **Phase 2:** ออกแบบและสร้างฐานข้อมูล PostgreSQL 16 + PostGIS 3.4 ด้วย Prisma พร้อมชุดเครื่องมือนำเข้าข้อมูล (`import:boundaries`, `import:ck`, `import:supabase`, `sync:photos`, `verify:parity`)
- [x] **Phase 3:** พัฒนา Backend REST API (Fastify + Prisma) สำหรับ Filters, KPI, Charts, Map GeoJSON, PostGIS Boundaries และ Paginated Tables
- [x] **Phase 4:** ปรับปรุง Frontend ให้เชื่อมต่อกับ Backend API แทน Supabase รองรับแผนที่ Esri/OSM ฟรีเมื่อไม่มี MapTiler Key และโหลดภาพถ่ายจากเซิร์ฟเวอร์ตนเอง (`/media/...`)
- [x] **Phase 5:** Deploy จริงบนเซิร์ฟเวอร์ KKU (`http://10.198.110.47/`), ทดสอบนำเข้า 90 ขอบเขตตำบล + 2 ตำบลตัวอย่าง (`ต.วังสวาบ` จ.ขอนแก่น & `ต.น้ำพ่น` จ.อุดรธานี) + ภาพถ่าย 76/76 ภาพครบ 100%, และเตรียมสคริปต์สำรอง/กู้คืนข้อมูล (`infra/scripts/backup.sh`, `restore.sh`)

### ระยะถัดไป (Nice-to-Have / Future Roadmap — v2.1+)
- **Admin Portal (`/admin`):** ระบบล็อกอินสำหรับเจ้าหน้าที่ เพิ่ม/แก้ไขข้อมูลแหล่งน้ำและโครงการผ่านหน้าเว็บ พร้อมหน้าอัปโหลดไฟล์ Excel/CSV แบบตรวจสอบข้อมูลอัตโนมัติ
- **Report Export:** ปุ่มส่งออกรายงาน Excel (`.xlsx`) และ PDF จากหน้าแดชบอร์ด
- **Epicollect5 Auto-Sync:** ตัวดึงข้อมูลภาคสนามจาก Epicollect5 อัตโนมัติเข้าสู่ฐานข้อมูลโดยไม่ต้องผ่าน Google Sheets

---

## 4. สารบัญเอกสารโครงการ (Documentation Index)

- [02-architecture-and-db.md](./02-architecture-and-db.md) — สถาปัตยกรรมระบบ โครงสร้างฐานข้อมูลจากไฟล์ CK และข้อกำหนด API
- [03-deployment-runbook.md](./03-deployment-runbook.md) — คู่มือติดตั้งและย้ายระบบด้วย Docker Compose และการสำรองข้อมูล
- [04-data-migration-guide.md](./04-data-migration-guide.md) — คู่มือการแปลงและนำเข้าข้อมูลจาก Google Sheets / Excel แบบฟอร์ม CK และภาพถ่าย
- [CHANGELOG.md](./CHANGELOG.md) — บันทึกประวัติการเปลี่ยนแปลงและการตัดสินใจเชิงเทคนิคตามวันที่
