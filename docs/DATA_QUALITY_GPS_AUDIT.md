# GPS Data Quality Audit & Correction Log / รายงานการตรวจสอบและแก้ไขพิกัด GPS

**Audit Date:** 2026-12-16  
**Scope:** All 4,655 GPS-tagged records across `water_sources` (3,799), `projects` (270), and `water_problems` (586) checked against PostGIS Tambon boundaries (`ST_Distance > 5 km`).

---

## 1. Auto-Fixed Records (56 Records) / รายการที่ระบบแก้ไขอัตโนมัติแล้ว

These 56 records had deterministic formatting or decimal-point errors that landed **within 0–2 km inside their assigned Tambon polygon** after conversion:

| Table | Subdistrict | Count | Root Cause & Fix Applied |
| :--- | :--- | :---: | :--- |
| `projects` | ต.โนนสะอาด อ.แวงใหญ่ จ.ขอนแก่น (`id` 524–533) | **10** | Entered in `DD.MMSS` (Degrees-Minutes-Seconds) instead of Decimal Degrees → converted (`0.00 km`, 100% inside Tambon) |
| `water_sources` | ต.หนองแปน อ.มัญจาคีรี จ.ขอนแก่น (`id` 1121 `หนองส้มโฮง`) | **1** | Entered in `DD.MMSS` → converted (`0.00 km`, 100% inside Tambon) |
| `water_problems` | ต.วังแสง อ.ชนบท จ.ขอนแก่น (`id` 377) | **1** | Extra digit typo `lat = 169.021975` → `16.021975` (`0.00 km`, inside Tambon) |
| `water_problems` | ต.หนองแปน / ต.ลำชี / ต.โคกสำราญ | **44** | Entered in `DD.MMSS` (including `#726` missing decimal `lng = 10327399` → `103.27399`) → converted to Decimal Degrees |

---

## 2. Records Requiring Manual Admin / Field Correction (14 Records) / รายการที่ต้องให้เจ้าหน้าที่ตรวจสอบแก้ไข

These **14 records** cannot be deterministically auto-fixed (e.g., recorded at an office/campus, missing digits, or ambiguous typo).  
Admins can view and fix them live anytime in **`/admin` → คุณภาพข้อมูล (Data Quality) → พิกัดนอกเขตตำบล (> 5 กม.)**.

### A. Project Bank (`projects` — 1 record)

| ID | Area (ต./อ./จ.) | Project Name | Current Lat, Lng | Distance Off | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **#476** | ต.กุดเค้า อ.มัญจาคีรี จ.ขอนแก่น | โครงการปรับปรุงซ่อมแซมฝายส่งน้ำ หมู่ที่ 6 บ้านหลุบ | `16.089063, 102` | 49.5 km | Missing decimals on `lng` (`102` instead of `102.5xxx`) |

### B. Water Sources (`water_sources` — 7 records)

| ID | Area (ต./อ./จ.) | Water Source Name | Current Lat, Lng | Distance Off | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **#982** | ต.นาฝาย อ.ภูผาม่าน จ.ขอนแก่น | แม่น้ำ | `16.47, 102.82` | 101.7 km | Recorded at KKU campus (Khon Kaen) |
| **#2814** | ต.ขามสมบูรณ์ อ.คง จ.นครราชสีมา | สระเก็บน้ำ | `14.993181, 103.094337` | 80.2 km | Outside Tambon (Buriram area) |
| **#3743** | ต.อีเซ อ.โพธิ์ศรีสุวรรณ จ.ศรีสะเกษ | หนองเบบ | `14.880697, 104.658859` | 79.2 km | Outside Tambon |
| **#2103** | ต.โนนสะอาด อ.แวงใหญ่ จ.ขอนแก่น | หนองนา | `16.42, 102.88` | 66.7 km | Recorded in Mueang Khon Kaen |
| **#2102** | ต.โนนสะอาด อ.แวงใหญ่ จ.ขอนแก่น | ระบบแหล่งน้ำ | `15.558, 102.852` | 57.8 km | Outside Tambon |
| **#2816** | ต.ขามสมบูรณ์ อ.คง จ.นครราชสีมา | คลองปิดทองรอบหมู่บ้าน | `15.212124, 102.244387` | 20.2 km | Outside Tambon |
| **#2759** | ต.ขามสมบูรณ์ อ.คง จ.นครราชสีมา | ฝายคลองโกรกแฝก ตัวที่ 15 | `15.461183, 102.385586` | 7.0 km | Near boundary — verify with officer |

### C. Water Problems (`water_problems` — 6 records)

| ID | Area (ต./อ./จ.) | Problem Description | Current Lat, Lng | Distance Off | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **#960** | ต.ธงธานี อ.ธวัชบุรี จ.ร้อยเอ็ด | สถานีสูบน้ำบ้านงิ้ว | `16.883778, 103.886859` | 84.7 km | Outside Tambon (Sakon Nakhon area) |
| **#469** | ต.โคกสำราญ อ.บ้านแฮด จ.ขอนแก่น | หนองอีตู้ | `16.942, 102.4218` | 82.2 km | Likely typo in `lat` (`16.9x` vs `16.1x`) + DMS `lng` |
| **#463** | ต.โคกสำราญ อ.บ้านแฮด จ.ขอนแก่น | ขุดลอกหนองวังหมากพลั่ว | `16.93853, 102.4324` | 81.5 km | Likely typo in `lat` (`16.9x` vs `16.1x`) + DMS `lng` |
| **#722** | ต.ลำชี อ.ฆ้องชัย จ.กาฬสินธุ์ | ปริมาณน้ำไม่เพียงทำการเกษตรในพื้นที่ติดกุดขี้นาค | `16.13908, 103.301349` | 16.6 km | Malformed DMS (`90` seconds in `16.13908`) |
| **#465** | ต.โคกสำราญ อ.บ้านแฮด จ.ขอนแก่น | หนองเชียงพิมพ์ | `16.084825, 102.714376` | 6.3 km | Verify with field officer |
| **#544** | ต.กุดเค้า อ.มัญจาคีรี จ.ขอนแก่น | ระบบประปาภูมิภาคเข้าไม่ถึง | `16.128672, 102.615954` | 5.3 km | Verify with field officer |

---

## 3. Additional Boundary Note
- `ต.บึงนคร อ.ธวัชบุรี จ.ร้อยเอ็ด` (`subdistrict_id = 127`, 8 water sources) currently has no PostGIS polygon (`boundary_geom IS NULL`). Add its official Tambon boundary GeoJSON when available.
