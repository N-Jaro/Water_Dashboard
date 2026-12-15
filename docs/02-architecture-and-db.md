# สถาปัตยกรรมระบบและฐานข้อมูล / System Architecture & Database Design

---

## 1. สถาปัตยกรรมระบบเป้าหมาย (Target Docker Architecture)

```mermaid
flowchart LR
    Client["Web Browser (Public / Staff)"] --> Nginx["Nginx Reverse Proxy (:80 / :443)"]
    Nginx -->|"/ (Static SPA)"| Frontend["React + TypeScript + Vite Build"]
    Nginx -->|"/api/*"| Backend["Fastify + Prisma API (Node.js + TS)"]
    Nginx -->|"/media/*"| MediaVol[("Local Photo Volume")]

    Backend --> Postgres[("PostgreSQL 16 + PostGIS")]
    Backend --> MediaVol
    ETL["CK Excel / CSV Importer CLI"] --> Postgres
    ETL --> MediaVol
```

### โครงสร้างโฟลเดอร์ Monorepo เป้าหมาย (Target Repository Structure)
```text
Water_Dashboard/
├── frontend/               # React 19 + TypeScript + Vite + Tailwind + AntD + MapLibre + Chart.js
│   └── Dockerfile
├── backend/                # Node.js + TypeScript + Fastify + Prisma
│   ├── prisma/             # schema.prisma + SQL migrations
│   ├── src/
│   │   ├── routes/         # REST API endpoints (/api/v1/...)
│   │   ├── services/       # Aggregation, filtering, GeoJSON formatting
│   │   └── scripts/        # CK Excel importer & Epicollect5/Drive photo downloader
│   └── Dockerfile
├── infra/
│   ├── nginx/              # Reverse proxy config (SPA routing + /api + /media)
│   └── scripts/            # Automated pg_dump & media backup/restore scripts
├── docs/                   # Bilingual (TH/EN) project & management documentation
├── docker-compose.yml      # Production portable stack
├── docker-compose.dev.yml  # Development overrides
└── .env.example            # Environment variable template
```

---

## 2. การวิเคราะห์โครงสร้างข้อมูลเดิมจากแบบฟอร์ม CK (Legacy CK Workbook Analysis)

จากการตรวจสอบไฟล์ตัวอย่างจริง `แบบฟอร์ม CK ตำบลวังสวาบ อำเภอภูผาม่าน จังหวัดขอนแก่น.xlsx` พบว่าแต่ละตำบลประกอบด้วย **20 แท็บ** แบ่งเป็น 4 กลุ่ม:

### กลุ่มที่ 1: ข้อมูลภาคสนาม Epicollect5 และแท็บจัดการแก้ไข (Survey & Sync Tabs)
- **`Raw_data`** (38 คอลัมน์ `A`–`AL`): ข้อมูลดิบจาก Epicollect5 มี `ec5_uuid`, `created_at`, `uploaded_at`, พื้นที่ (`จังหวัด`, `อำเภอ`, `ตำบล`, `หมู่ที่`, `หมู่บ้าน`), `ชื่อแหล่งน้ำ`, `ประเภทแหล่งน้ำ`, ขนาด (`กว้าง`, `ยาว`, `ลึก`), `การใช้ประโยชน์`, `ปัญหา`, ลิงก์ภาพถ่าย (`https://five.epicollect.net/api/media/...`), และพิกัด GPS/UTM (`{UTM_Zone, UTM_Easting, latitude, longitude, accuracy}`)
- **`Edit_Rawdata`**: ข้อมูล `Raw_data` ที่เจ้าหน้าที่แก้ไขแล้ว (ใช้เป็นแหล่งหลักของ `water_sources`)
- **`EDIT_RAWDATA_OVERRIDES`**, **`MANUAL_RECORDS`**, **`DELETED_RECORDS`**, **`STATUS`**: แท็บเสริมสำหรับควบคุมการซิงก์ Apps Script ใน Google Sheets *(จะถูกแทนที่ด้วยคอลัมน์ `is_manually_edited`, `deleted_at`, และ `import_batches` ใน PostgreSQL)*

### กลุ่มที่ 2: แบบฟอร์ม CK ที่ใช้งานบนหน้าแดชบอร์ดปัจจุบัน (Dashboard-Active CK Forms)
| แท็บ / Sheet | ชื่อแบบฟอร์ม (TH) | หน้าที่ในระบบ (Role in Dashboard) |
| :--- | :--- | :--- |
| **`CK002`** | สำรวจบริเวณพื้นที่ประสบปัญหา | ข้อมูลปัญหาด้านน้ำ 4 ด้าน (`น้ำอุปโภคบริโภค`, `น้ำเพื่อการผลิต`, `น้ำท่วม`, `น้ำเสีย`), ยุทธศาสตร์, ขนาดพื้นที่ (ไร่), ผลกระทบ, ระยะเวลา และพิกัด Lat/Long |
| **`CK003`** | สำรวจเส้นทางน้ำ | เส้นทางน้ำ/ลำห้วย (`กว้าง × ยาว × ลึก = ปริมาณเก็บกัก ลบ.ม.`), เชื่อมกับ `water_sources` ด้วย `uuid` |
| **`CK004`** | สำรวจแหล่งเก็บกักน้ำผิวดิน | สระน้ำ/อ่างเก็บน้ำ/หนองบึง (`กว้าง`, `ยาว`, `ลึก`, `พื้นที่ผิวน้ำ ไร่`, `ปริมาณเก็บกัก ลบ.ม.`), เชื่อมด้วย `uuid` |
| **`CK005`** | สำรวจอาคารชลศาสตร์ | ฝาย/อาคารชลศาสตร์ (`กว้าง`, `ยาว`, `สูง/ลึก`, `ปริมาณเก็บกัก ลบ.ม.`), เชื่อมด้วย `uuid` |
| **`CK006`** | สำรวจน้ำใต้ดิน | บ่อบาดาล/บ่อตื้น (`ขนาดบ่อ นิ้ว`, `ความลึก ม.`, `ความจุถัง ลบ.ม.`), เชื่อมด้วย `uuid` |
| **`CK007`** | สำรวจน้ำประปา | ระบบประปาหมู่บ้าน (`น้ำต้นทุน บาดาล/ผิวดิน`, `ปริมาณเก็บกัก ลบ.ม.`), เชื่อมด้วย `uuid` |
| **`Project Bank`** | ธนาคารโครงการบริหารจัดการน้ำ | โครงการตามยุทธศาสตร์ 5 ด้าน, พื้นที่, พิกัด Lat/Long, ปีงบประมาณ, งบประมาณ, ประโยชน์ที่คาดว่าจะได้รับ, หน่วยงานรับผิดชอบ/สนับสนุน → แสดงบนหน้า `/water-management` |

### กลุ่มที่ 3: แบบฟอร์ม CK ข้อมูลพื้นฐานตำบล (Tambon Baseline Forms)
- **`CK001`** (ทำเนียบผู้นำ — ข้อมูลส่วนบุคคล), **`CK008`** (ประชากรรายหมู่บ้าน), **`CK009`** (พื้นที่เกษตรกรรมรายหมู่บ้าน), **`CK010`** (ปศุสัตว์รายหมู่บ้าน), **`CK011`** (อุตสาหกรรม/ราชการ/ท่องเที่ยว)
- **`รหัสลุ่มน้ำ`** (ตารางจับคู่หมู่บ้านกับรหัสลุ่มน้ำหลัก/สาขา) และ **`รหัสแบบฟอร์ม`**

---

## 3. การเปรียบเทียบฐานข้อมูลเดิม (v1 Supabase) กับฐานข้อมูลใหม่ (v2 PostgreSQL + PostGIS)

จากการตรวจสอบโครงสร้าง SQL ของฐานข้อมูลเดิม (`Supabase`) พบตารางหลัก 4 ตาราง (`water_sources`, `water_problems`, `water_storage`, `project_bank`) และตารางสำรองแบบ Manual 1 ตาราง (`water_sources_backup_20261103`) โดยมีข้อจำกัดสำคัญคือ:
- ไม่มี Foreign Key และเก็บชื่อ `province`, `district`, `subdistrict`, `village` เป็นข้อความซ้ำทุกแถว (เสี่ยงต่อคำสะกดผิดแยกกลุ่มข้อมูล)
- ไม่มีคอลัมน์ภูมิสารสนเทศ PostGIS (เก็บ `lat`, `lng` เป็นตัวเลขธรรมดา และขอบเขตตำบลยังเป็นไฟล์ Static)
- ตาราง `water_problems` เก็บเพียง 4 คอลัมน์ ทำให้ข้อมูลรายละเอียดจาก `CK002` (ขนาดพื้นที่ ครัวเรือน พิกัด ยุทธศาสตร์) สูญหาย
- ตาราง `water_storage` เชื่อมโยงแบบหลวม (`ec5_uuid` ไม่ใช่ FK และบางแถวเป็น `NULL`) ทำให้หน้าเว็บต้องดึงทั้งสองตารางมาจับคู่เองบนเบราว์เซอร์

### โครงสร้างฐานข้อมูลใหม่ (Finalized v2 PostgreSQL 16 + PostGIS Schema)

เพื่อรองรับทั้ง **การย้ายข้อมูลเดิมจาก Supabase 100% (Exact KPI Parity)** และ **การนำเข้าไฟล์ Excel แบบฟอร์ม CK รายตำบลโดยตรง** ออกแบบฐานข้อมูลเป็น 5 ชั้น:

1. **ชั้นข้อมูลหลักภูมิศาสตร์และรหัสอ้างอิง (Master Geographic & Lookup Tables):**
   - `provinces` (`id`, `name_th` UNIQUE)
   - `districts` (`id`, `province_id` FK, `name_th`)
   - `subdistricts` (`id`, `district_id` FK, `name_th`, `boundary_geom geometry(MultiPolygon, 4326)`) — แทนที่ไฟล์ `tambon_boundary.geojson`
   - `villages` (`id`, `subdistrict_id` FK, `moo_no`, `name_th`, `main_watershed_code`, `main_watershed_name`, `sub_watershed_code`, `sub_watershed_name`)
   - `water_types` (`id`, `name_th` UNIQUE, `default_ck_form`, `sort_order`, `color_hex`)
   - `problem_categories` (`id`, `name_th` UNIQUE, `color_hex`) — 4 ด้านมาตรฐาน (`น้ำอุปโภคบริโภค`, `น้ำเพื่อการผลิต`, `น้ำท่วม`, `น้ำเสีย`)
   - `strategies` (`id`, `strategy_no` 1–5, `name_th` UNIQUE, `color_hex`)
2. **ชั้นข้อมูลแหล่งน้ำและปริมาณเก็บกัก (Water Sources & Storage):**
   - `water_sources`: แหล่งน้ำ 1 แห่งต่อ 1 แถว (`ec5_uuid` nullable UNIQUE, `subdistrict_id` FK, `village_id` FK, `water_type_id` FK, `water_name`, `sub_type`, `width_m`, `length_m`, `depth_m`, `volume_m3`, `usage`, `usage_desc`, `problem_text`, `lat`, `lng`, `geom geometry(Point, 4326)`, `source_code`, `epicollect_project`, `original_image_url`, `local_image_path`, `thumbnail_path`, `image_sync_status`, `source_origin`, `is_manually_edited`, `deleted_at`, `import_batch_id` FK, `ec5_created_at`, `ec5_uploaded_at`)
   - `water_storage_entries`: เก็บข้อมูลปริมาณเก็บกักและรายละเอียดวิศวกรรมจาก `CK003`–`CK007` (และรองรับตาราง `water_storage` เดิมจาก Supabase แม้แถวที่ `ec5_uuid IS NULL`) มี `water_source_id` (nullable FK), `ec5_uuid`, `subdistrict_id` FK, `water_type_id` FK, `source_sheet` (`CK003`–`CK007`), `storage_volume_m3`, `official_storage_volume_m3`, `surface_area_rai`, `borehole_diameter_inch`, `tank_capacity_m3`, `raw_water_origin`, `work_code`, `work_category`, `responsible_agency`, `condition_status`, `remediation_plan`, `benefit_rai`, `benefit_households`, `extra_attributes JSONB`, `deleted_at`
3. **ชั้นปัญหาด้านน้ำและธนาคารโครงการ (Problems & Project Bank):**
   - `water_problems` (`CK002` + Supabase `water_problems`): `subdistrict_id` FK, `village_id` FK, `problem_category_id` FK, `strategy_id` FK, `problem_area_desc`, `affected_area_rai`, `affected_households`, `affected_residential`, `affected_crops_rai`, `affected_livestock`, `occurrence_period`, `duration_days`, `duration_months`, `remarks`, `lat`, `lng`, `geom geometry(Point, 4326)`, `external_row_hash`, `deleted_at`
   - `projects` (`Project Bank` + Supabase `project_bank`): `subdistrict_id` FK, `village_id` FK, `strategy_id` FK, `water_source_id` (nullable FK), `seq_no`, `project_name`, `project_detail`, `water_source_name`, `village_no`, `village_name`, `budget_year`, `budget_amount DECIMAL(15,2)`, `expected_benefit`, `responsible_agency`, `supporting_agency`, `remarks`, `lat`, `lng`, `geom geometry(Point, 4326)`, `external_row_hash`, `deleted_at`
4. **ชั้นข้อมูลพื้นฐานตำบล (Tambon Baseline Tables — Extensible for Future Dashboards):**
   - `tambon_demographics` (`CK008`), `tambon_agriculture` (`CK009`), `tambon_livestock` (`CK010`), `tambon_facilities` (`CK011`) *(ไม่นำเข้าข้อมูลส่วนบุคคล `CK001` สู่ตารางสาธารณะ)*
5. **ชั้นติดตามการนำเข้าข้อมูลและตรวจสอบ (Migration & Audit Tables):**
   - `import_batches` (เก็บชื่อไฟล์/แหล่งที่มา, SHA-256, โหมด `DRY_RUN`/`COMMIT`, สถิติรายตาราง, สถานะ)
   - `import_issues` (บันทึก Error/Warning รายแถว เช่น พิกัดผิดพลาด ชื่อหมู่บ้านสะกดไม่ตรงกัน เพื่อให้ทีมตรวจสอบก่อนนำเข้าจริง)

### รองรับเครื่องมือย้ายข้อมูล 2 ทาง (Dual-Source Migration Tool)
1. **`import:supabase`** — นำเข้าข้อมูลปัจจุบันทั้งหมดจาก Supabase (`water_sources`, `water_storage`, `water_problems`, `project_bank`) เข้าสู่ v2 ทันทีเพื่อให้ตัวเลขบนแดชบอร์ดตรงกับระบบเดิม 100% ตั้งแต่วันแรก
2. **`import:ck`** — นำเข้าไฟล์ Excel แบบฟอร์ม CK รายตำบล (รองรับทั้งเทมเพลต 20 แท็บ และ 16 แท็บ แบบไฟล์เดี่ยวหรือทั้งโฟลเดอร์) พร้อมโหมด `--dry-run`, `--commit`, และการตรวจสอบตัวเลข (`verify:parity`)
3. **`sync:photos`** — ดาวน์โหลดภาพถ่ายจาก Epicollect5 (`kc2004`, `water22`, ฯลฯ) และ Google Drive มาเก็บในเซิร์ฟเวอร์ KKU พร้อมสร้าง Thumbnail อัตโนมัติ

---

## 4. ข้อกำหนด REST API เบื้องต้น (Planned API Endpoints)

| Method & Endpoint | คำอธิบาย / Description |
| :--- | :--- |
| `GET /api/v1/health` | ตรวจสอบสถานะ API และฐานข้อมูล (Docker healthcheck) |
| `GET /api/v1/filters` | คืนค่ารายการ `provinces`, `districts`, `subdistricts`, `types`, `years`, `strategies` แบบ Cascading |
| `GET /api/v1/dashboard/summary` | คำนวณ KPI (`totalWaterSource`, `totalStorage`), กราฟปริมาณกักเก็บ, สัดส่วนประเภท, ปัญหา 4 ด้าน และการใช้ประโยชน์ |
| `GET /api/v1/water-sources` | รายการแหล่งน้ำแบบแบ่งหน้า (`page`, `pageSize`) และกรองตามพื้นที่/ประเภท |
| `GET /api/v1/water-sources/geojson` | GeoJSON จุดพิกัดแหล่งน้ำทั้งหมดตามเงื่อนไขตัวกรองสำหรับ MapLibre |
| `GET /api/v1/projects` | รายการโครงการ Project Bank แบบแบ่งหน้า กรองตามพื้นที่/ปี/ยุทธศาสตร์/คำค้นหา |
| `GET /api/v1/projects/summary` | KPI จำนวนโครงการ, งบประมาณรวม และสัดส่วนตามยุทธศาสตร์ 5 ด้าน |
| `GET /api/v1/projects/geojson` | GeoJSON จุดพิกัดโครงการสำหรับ `ProjectMap` |
| `GET /api/v1/boundaries/geojson` | GeoJSON ขอบเขตตำบลจาก PostGIS (รองรับการกรองตามจังหวัด/อำเภอ/ตำบล) |
