import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import ExcelJS from "exceljs";
import { prisma } from "../lib/prisma.js";
import {
  cleanStr,
  cleanThaiPlace,
  ensureLocationHierarchy,
  ensureVillage,
  extractEpicollectProject,
  isValidThailandCoord,
  resolveProblemCategoryId,
  resolveStrategyId,
  resolveWaterTypeId,
  setPointGeometry,
  toFloat,
  toInt,
} from "../lib/geoHelper.js";

interface IssueRecord {
  sheetName: string;
  rowNumber?: number;
  severity: "WARNING" | "ERROR";
  fieldName?: string;
  rawValue?: string;
  message: string;
}

function getCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val == null) return "";
  if (typeof val === "object") {
    if ("result" in val && val.result != null) return String(val.result).trim();
    if ("text" in val && val.text != null) return String(val.text).trim();
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join("").trim();
    }
    if (val instanceof Date) return val.toISOString();
    return "";
  }
  return String(val).trim();
}

function rowToLetterMap(row: ExcelJS.Row): Record<string, string> {
  const map: Record<string, string> = {};
  row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const text = getCellText(cell);
    if (text !== "") {
      const colLetter = columnNumberToLetter(colNumber);
      map[colLetter] = text;
    }
  });
  return map;
}

function columnNumberToLetter(col: number): string {
  let letter = "";
  let n = col;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function parseGpsString(raw: string | undefined): { lat: number | null; lng: number | null } {
  if (!raw) return { lat: null, lng: null };
  // Use the LAST valid latitude/longitude match (Edit_Rawdata overrides sometimes append corrected coords)
  const latMatches = Array.from(raw.matchAll(/latitude\s*=\s*(-?\d+(?:\.\d+)?)/gi));
  const lngMatches = Array.from(raw.matchAll(/longitude\s*=\s*(-?\d+(?:\.\d+)?)/gi));
  const lat = latMatches.length > 0 ? Number(latMatches[latMatches.length - 1][1]) : null;
  const lng = lngMatches.length > 0 ? Number(lngMatches[lngMatches.length - 1][1]) : null;
  return {
    lat: lat != null && Number.isFinite(lat) ? lat : null,
    lng: lng != null && Number.isFinite(lng) ? lng : null,
  };
}

function parseLocationFromTitleOrFilename(text: string): {
  province: string;
  district: string;
  subdistrict: string;
} {
  const baseName = (text.split(/[\\/]/).pop() ?? text).replace(/\.xlsx$/i, "");
  const sub = baseName.match(/(?:ตำบล|ต\.)\s*([^\s]+)/u)?.[1] ?? "";
  const dist = baseName.match(/(?:อำเภอ|อ\.)\s*([^\s]+)/u)?.[1] ?? "";
  const prov = baseName.match(/(?:จังหวัด|จ\.)\s*([^\s]+)/u)?.[1] ?? "";
  return {
    province: cleanThaiPlace(prov),
    district: cleanThaiPlace(dist),
    subdistrict: cleanThaiPlace(sub),
  };
}

function makeHash(parts: Array<string | number | null | undefined>): string {
  return crypto
    .createHash("sha256")
    .update(parts.map((p) => String(p ?? "").trim()).join("|"))
    .digest("hex");
}

function parseDateSafe(raw: string | undefined): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export interface ImportWorkbookResult {
  fileName: string;
  templateVariant: string;
  mode: "DRY-RUN" | "COMMIT";
  province: string;
  district: string;
  subdistrict: string;
  parsed: {
    waterSources: number;
    storageEntries: number;
    problems: number;
    projects: number;
    villages: number;
  };
  ckCounts: Record<string, number>;
  stats: Record<string, number>;
  batchId?: number;
  issues: IssueRecord[];
}

export async function importWorkbook(
  filePath: string,
  options: { commit: boolean; force: boolean; includeBaselines: boolean; displayFileName?: string },
): Promise<ImportWorkbookResult> {
  const fileName = options.displayFileName || path.basename(filePath);
  const fileBuf = fs.readFileSync(filePath);
  const fileHash = crypto.createHash("sha256").update(fileBuf).digest("hex");

  console.log(`\n============================================================`);
  console.log(`📄 Processing: ${fileName} [${options.commit ? "COMMIT" : "DRY-RUN"}]`);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const sheetNames = workbook.worksheets.map((ws) => ws.name);
  const hasEditRawdata = sheetNames.includes("Edit_Rawdata");
  const templateVariant = hasEditRawdata ? "20-tab (with Edit_Rawdata)" : "16-tab (Raw_data only)";
  console.log(`   Template detected: ${templateVariant} (${sheetNames.length} sheets)`);

  const issues: IssueRecord[] = [];
  const stats: Record<string, number> = {
    waterSourcesUpserted: 0,
    waterSourcesSkippedManual: 0,
    waterSourcesSoftDeleted: 0,
    storageEntriesUpserted: 0,
    problemsUpserted: 0,
    projectsUpserted: 0,
    villagesSynced: 0,
    baselinesSynced: 0,
    warnings: 0,
    errors: 0,
  };

  // 1. Read STATUS sheet expected counts
  const statusExpected: Record<string, number> = {};
  const statusSheet = workbook.getWorksheet("STATUS");
  if (statusSheet) {
    statusSheet.eachRow((row) => {
      const m = rowToLetterMap(row);
      if (m.A && /^CK\d{3}$/i.test(m.A)) {
        statusExpected[m.A.toUpperCase()] = toInt(m.B) ?? 0;
      }
    });
  }

  // 2. Determine Tambon location fallback from filename, CK sheet title (A2), or Raw_data
  let defaultLoc = parseLocationFromTitleOrFilename(fileName);
  if (!defaultLoc.province || !defaultLoc.district || !defaultLoc.subdistrict) {
    for (const candidate of ["CK003", "CK004", "CK002", "CK001"]) {
      const ws = workbook.getWorksheet(candidate);
      if (!ws) continue;
      const titleA2 = getCellText(ws.getCell("A2"));
      const parsed = parseLocationFromTitleOrFilename(titleA2);
      if (!defaultLoc.province && parsed.province) defaultLoc.province = parsed.province;
      if (!defaultLoc.district && parsed.district) defaultLoc.district = parsed.district;
      if (!defaultLoc.subdistrict && parsed.subdistrict) defaultLoc.subdistrict = parsed.subdistrict;
      if (defaultLoc.province && defaultLoc.district && defaultLoc.subdistrict) break;
    }
  }
  const rawSheet = workbook.getWorksheet(hasEditRawdata ? "Edit_Rawdata" : "Raw_data");
  if (rawSheet) {
    rawSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1 || (defaultLoc.province && defaultLoc.district && defaultLoc.subdistrict)) return;
      const m = rowToLetterMap(row);
      if (m.E && m.F && m.G) {
        defaultLoc = {
          province: cleanThaiPlace(m.E),
          district: cleanThaiPlace(m.F),
          subdistrict: cleanThaiPlace(m.G),
        };
      }
    });
  }

  if (!defaultLoc.province || !defaultLoc.district || !defaultLoc.subdistrict) {
    issues.push({
      sheetName: "WORKBOOK",
      severity: "ERROR",
      message: "Could not detect province/district/subdistrict from filename or Raw_data",
    });
  }
  console.log(
    `   Location: ต.${defaultLoc.subdistrict} อ.${defaultLoc.district} จ.${defaultLoc.province}`,
  );

  // 3. Parse DELETED_RECORDS & EDIT_RAWDATA_OVERRIDES if present
  const deletedUuids = new Set<string>();
  const delSheet = workbook.getWorksheet("DELETED_RECORDS");
  if (delSheet) {
    delSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const m = rowToLetterMap(row);
      if (m.A && m.A.length >= 10) deletedUuids.add(m.A.trim());
    });
  }

  const overridesByUuid = new Map<string, Record<string, unknown>>();
  const ovSheet = workbook.getWorksheet("EDIT_RAWDATA_OVERRIDES");
  if (ovSheet) {
    ovSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const m = rowToLetterMap(row);
      if (m.A && m.B) {
        try {
          overridesByUuid.set(m.A.trim(), JSON.parse(m.B));
        } catch {
          issues.push({
            sheetName: "EDIT_RAWDATA_OVERRIDES",
            rowNumber,
            severity: "WARNING",
            rawValue: m.B.slice(0, 80),
            message: "Invalid JSON in EDIT_RAWDATA_OVERRIDES; skipped override",
          });
        }
      }
    });
  }

  // 4. Parse Raw_data / Edit_Rawdata (+ MANUAL_RECORDS)
  interface ParsedWaterSource {
    rowNumber: number;
    ec5Uuid: string;
    province: string;
    district: string;
    subdistrict: string;
    mooNo: number | null;
    villageName: string | null;
    waterName: string;
    waterTypeRaw: string | null;
    subType: string | null;
    widthM: number | null;
    lengthM: number | null;
    depthM: number | null;
    rawVolume: number;
    usage: string | null;
    usageDesc: string | null;
    problemText: string | null;
    lat: number | null;
    lng: number | null;
    originalImageUrl: string | null;
    epicollectProject: string | null;
    sourceOrigin: string;
    ec5CreatedAt: Date | null;
    ec5UploadedAt: Date | null;
  }

  const parsedWaterSources: ParsedWaterSource[] = [];
  const seenWaterSourceUuids = new Set<string>();
  const waterSourceSheets: Array<{ ws: ExcelJS.Worksheet | undefined; origin: string }> = [
    { ws: rawSheet, origin: hasEditRawdata ? "CK_EDIT_RAWDATA" : "CK_RAW_DATA" },
    { ws: workbook.getWorksheet("MANUAL_RECORDS"), origin: "CK_MANUAL" },
  ];

  for (const { ws, origin } of waterSourceSheets) {
    if (!ws) continue;
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const m = rowToLetterMap(row);
      const uuid = cleanStr(m.A);
      const waterName = cleanStr(m.J) || cleanStr(m.D);
      if (!uuid && !waterName) return;

      // Edit_Rawdata already contains edited copies of MANUAL_RECORDS; never overwrite them with stale raw manual rows
      if (uuid && seenWaterSourceUuids.has(uuid)) {
        return;
      }
      if (uuid) {
        seenWaterSourceUuids.add(uuid);
      }

      // Apply column-index overrides if present
      if (uuid && overridesByUuid.has(uuid)) {
        const ov = overridesByUuid.get(uuid)!;
        for (const [colIdxStr, val] of Object.entries(ov)) {
          const colIdx = Number(colIdxStr);
          if (Number.isFinite(colIdx) && colIdx >= 0) {
            const letter = columnNumberToLetter(colIdx + 1);
            if (val != null && String(val).trim() !== "") {
              m[letter] = String(val).trim();
            }
          }
        }
      }

      const gps = parseGpsString(m.AL);
      if ((gps.lat != null || gps.lng != null) && !isValidThailandCoord(gps.lat, gps.lng)) {
        issues.push({
          sheetName: ws.name,
          rowNumber,
          severity: "WARNING",
          fieldName: "AL (GPS)",
          rawValue: `${gps.lat},${gps.lng}`,
          message: "Coordinates outside Thailand bounding box",
        });
      }

      const subType =
        cleanStr(m.L) ||
        cleanStr(m.M) ||
        cleanStr(m.N) ||
        cleanStr(m.O) ||
        cleanStr(m.P) ||
        cleanStr(m.Q) ||
        cleanStr(m.R) ||
        cleanStr(m.S) ||
        null;

      const widthM = toFloat(m.AE);
      const lengthM = toFloat(m.AF);
      const depthM = toFloat(m.AG);
      const imgUrl = cleanStr(m.AK);

      parsedWaterSources.push({
        rowNumber,
        ec5Uuid: uuid || makeHash([defaultLoc.province, defaultLoc.district, defaultLoc.subdistrict, waterName, rowNumber]),
        province: cleanThaiPlace(m.E) || defaultLoc.province,
        district: cleanThaiPlace(m.F) || defaultLoc.district,
        subdistrict: cleanThaiPlace(m.G) || defaultLoc.subdistrict,
        mooNo: toInt(m.H),
        villageName: cleanStr(m.I),
        waterName: waterName || "ไม่ระบุชื่อแหล่งน้ำ",
        waterTypeRaw: cleanStr(m.K),
        subType,
        widthM,
        lengthM,
        depthM,
        rawVolume: toFloat(m.U) ?? (widthM && lengthM && depthM ? widthM * lengthM * depthM : 0),
        usage: cleanStr(m.AH),
        usageDesc: cleanStr(m.AI),
        problemText: cleanStr(m.AJ),
        lat: gps.lat,
        lng: gps.lng,
        originalImageUrl: imgUrl,
        epicollectProject: extractEpicollectProject(imgUrl),
        sourceOrigin: origin,
        ec5CreatedAt: parseDateSafe(m.B),
        ec5UploadedAt: parseDateSafe(m.C),
      });
    });
  }

  // 5. Parse รหัสลุ่มน้ำ (handles both village-level & tambon-level variants)
  interface ParsedVillage {
    mooNo: number;
    nameTh: string;
    mainCode: string | null;
    mainName: string | null;
    subCode: string | null;
    subName: string | null;
  }
  const parsedVillages: ParsedVillage[] = [];
  const wsSheet = workbook.getWorksheet("รหัสลุ่มน้ำ");
  if (wsSheet) {
    const headerRow1 = rowToLetterMap(wsSheet.getRow(1));
    const isVillageLevel = (headerRow1.C ?? "").includes("หมู่");
    if (isVillageLevel) {
      wsSheet.eachRow((row, rowNumber) => {
        if (rowNumber <= 2) return;
        const m = rowToLetterMap(row);
        const mooNo = toInt(m.C);
        const nameTh = cleanStr(m.D);
        if (mooNo != null && nameTh) {
          parsedVillages.push({
            mooNo,
            nameTh,
            mainCode: cleanStr(m.E),
            mainName: cleanStr(m.F),
            subCode: cleanStr(m.G),
            subName: cleanStr(m.H),
          });
        }
      });
    }
  }

  // 6. Parse CK003–CK007 storage & engineering details
  interface ParsedStorage {
    sheetName: string;
    rowNumber: number;
    ec5Uuid: string | null;
    seqNo: string | null;
    waterName: string;
    workCode: string | null;
    workCategory: string | null;
    subType: string | null;
    projectType: string | null;
    responsibleAgency: string | null;
    conditionStatus: string | null;
    remediationPlan: string | null;
    mooNo: number | null;
    villageName: string | null;
    lat: number | null;
    lng: number | null;
    mainWatershedCode: string | null;
    mainWatershedName: string | null;
    subWatershedCode: string | null;
    subWatershedName: string | null;
    widthM: number | null;
    lengthM: number | null;
    depthM: number | null;
    surfaceAreaRai: number | null;
    storageVolumeM3: number;
    officialStorageVolumeM3: number | null;
    boreholeDiameterInch: number | null;
    tankCapacityM3: number | null;
    rawWaterOrigin: string | null;
    flowStatus: string | null;
    flowPeriod: string | null;
    benefitRai: number | null;
    benefitHouseholds: number | null;
    benefitVillages: string | null;
    remarks: string | null;
  }

  const parsedStorage: ParsedStorage[] = [];
  const ckCounts: Record<string, number> = { CK002: 0, CK003: 0, CK004: 0, CK005: 0, CK006: 0, CK007: 0 };

  const parseCkStorageSheet = (sheetName: "CK003" | "CK004" | "CK005" | "CK006" | "CK007") => {
    const ws = workbook.getWorksheet(sheetName);
    if (!ws) return;
    ws.eachRow((row, rowNumber) => {
      if (rowNumber < 7) return;
      const m = rowToLetterMap(row);
      const waterName = cleanStr(m.B);
      if (!waterName) return;
      ckCounts[sheetName]++;

      const uuid = cleanStr(m.AD) || cleanStr(m.AH);
      let entry: ParsedStorage;

      if (sheetName === "CK003") {
        entry = {
          sheetName,
          rowNumber,
          ec5Uuid: uuid,
          seqNo: cleanStr(m.A),
          waterName,
          workCode: cleanStr(m.C),
          workCategory: cleanStr(m.D),
          subType: cleanStr(m.E),
          projectType: cleanStr(m.F),
          responsibleAgency: cleanStr(m.G),
          conditionStatus: cleanStr(m.H),
          remediationPlan: cleanStr(m.I),
          mooNo: null,
          villageName: null,
          lat: null,
          lng: null,
          mainWatershedCode: cleanStr(m.J),
          mainWatershedName: cleanStr(m.K),
          subWatershedCode: cleanStr(m.L),
          subWatershedName: cleanStr(m.M),
          lengthM: toFloat(m.N),
          widthM: toFloat(m.O),
          depthM: toFloat(m.P),
          surfaceAreaRai: null,
          storageVolumeM3: toFloat(m.Q) ?? 0,
          officialStorageVolumeM3: toFloat(m.R),
          boreholeDiameterInch: null,
          tankCapacityM3: null,
          rawWaterOrigin: null,
          flowStatus: cleanStr(m.S),
          flowPeriod: cleanStr(m.T),
          benefitRai: toFloat(m.U),
          benefitHouseholds: toInt(m.V),
          benefitVillages: cleanStr(m.W),
          remarks: cleanStr(m.X),
        };
      } else if (sheetName === "CK004") {
        entry = {
          sheetName,
          rowNumber,
          ec5Uuid: uuid,
          seqNo: cleanStr(m.A),
          waterName,
          workCode: cleanStr(m.C),
          workCategory: cleanStr(m.D),
          subType: cleanStr(m.E),
          projectType: cleanStr(m.F),
          responsibleAgency: cleanStr(m.G),
          conditionStatus: cleanStr(m.H),
          remediationPlan: cleanStr(m.I),
          mooNo: toInt(m.J),
          villageName: cleanStr(m.K),
          lat: toFloat(m.L),
          lng: toFloat(m.M),
          mainWatershedCode: cleanStr(m.N),
          mainWatershedName: cleanStr(m.O),
          subWatershedCode: cleanStr(m.P),
          subWatershedName: cleanStr(m.Q),
          widthM: toFloat(m.R),
          lengthM: toFloat(m.S),
          depthM: toFloat(m.T),
          surfaceAreaRai: toFloat(m.U),
          storageVolumeM3: toFloat(m.V) ?? 0,
          officialStorageVolumeM3: toFloat(m.W),
          boreholeDiameterInch: null,
          tankCapacityM3: null,
          rawWaterOrigin: null,
          flowStatus: null,
          flowPeriod: null,
          benefitRai: toFloat(m.X),
          benefitHouseholds: toInt(m.Y),
          benefitVillages: cleanStr(m.Z),
          remarks: cleanStr(m.AA),
        };
      } else if (sheetName === "CK005") {
        entry = {
          sheetName,
          rowNumber,
          ec5Uuid: uuid,
          seqNo: cleanStr(m.A),
          waterName,
          workCode: cleanStr(m.C),
          workCategory: cleanStr(m.D),
          subType: cleanStr(m.E),
          projectType: cleanStr(m.F),
          responsibleAgency: cleanStr(m.G),
          conditionStatus: cleanStr(m.H),
          remediationPlan: cleanStr(m.I),
          mooNo: toInt(m.J),
          villageName: cleanStr(m.K),
          lat: toFloat(m.L),
          lng: toFloat(m.M),
          mainWatershedCode: cleanStr(m.O),
          mainWatershedName: cleanStr(m.P),
          subWatershedCode: cleanStr(m.Q),
          subWatershedName: cleanStr(m.R),
          widthM: toFloat(m.S),
          lengthM: toFloat(m.T),
          depthM: toFloat(m.U),
          surfaceAreaRai: null,
          storageVolumeM3: toFloat(m.V) ?? 0,
          officialStorageVolumeM3: toFloat(m.W),
          boreholeDiameterInch: null,
          tankCapacityM3: null,
          rawWaterOrigin: null,
          flowStatus: null,
          flowPeriod: null,
          benefitRai: toFloat(m.X),
          benefitHouseholds: toInt(m.Y),
          benefitVillages: cleanStr(m.Z),
          remarks: cleanStr(m.AA),
        };
      } else if (sheetName === "CK006") {
        entry = {
          sheetName,
          rowNumber,
          ec5Uuid: uuid,
          seqNo: cleanStr(m.A),
          waterName,
          workCode: cleanStr(m.C),
          workCategory: cleanStr(m.D),
          subType: cleanStr(m.E),
          projectType: cleanStr(m.F),
          responsibleAgency: cleanStr(m.G),
          conditionStatus: cleanStr(m.H),
          remediationPlan: cleanStr(m.I),
          mooNo: toInt(m.K),
          villageName: cleanStr(m.L),
          lat: toFloat(m.M),
          lng: toFloat(m.N),
          mainWatershedCode: cleanStr(m.O),
          mainWatershedName: cleanStr(m.P),
          subWatershedCode: cleanStr(m.Q),
          subWatershedName: cleanStr(m.R),
          widthM: null,
          lengthM: null,
          depthM: toFloat(m.T),
          surfaceAreaRai: null,
          storageVolumeM3: toFloat(m.U) ?? 0,
          officialStorageVolumeM3: null,
          boreholeDiameterInch: toFloat(m.S),
          tankCapacityM3: toFloat(m.U),
          rawWaterOrigin: null,
          flowStatus: null,
          flowPeriod: null,
          benefitRai: toFloat(m.V),
          benefitHouseholds: toInt(m.W),
          benefitVillages: cleanStr(m.X),
          remarks: cleanStr(m.Y),
        };
      } else {
        // CK007
        entry = {
          sheetName,
          rowNumber,
          ec5Uuid: uuid,
          seqNo: cleanStr(m.A),
          waterName,
          workCode: cleanStr(m.C),
          workCategory: cleanStr(m.D),
          subType: cleanStr(m.E),
          projectType: cleanStr(m.F),
          responsibleAgency: cleanStr(m.G),
          conditionStatus: cleanStr(m.H),
          remediationPlan: cleanStr(m.I),
          mooNo: toInt(m.J),
          villageName: cleanStr(m.K),
          lat: toFloat(m.L),
          lng: toFloat(m.M),
          mainWatershedCode: cleanStr(m.N),
          mainWatershedName: cleanStr(m.O),
          subWatershedCode: cleanStr(m.P),
          subWatershedName: cleanStr(m.Q),
          widthM: null,
          lengthM: null,
          depthM: null,
          surfaceAreaRai: null,
          storageVolumeM3: toFloat(m.S) ?? 0,
          officialStorageVolumeM3: toFloat(m.T),
          boreholeDiameterInch: null,
          tankCapacityM3: null,
          rawWaterOrigin: cleanStr(m.R),
          flowStatus: null,
          flowPeriod: null,
          benefitRai: toFloat(m.U),
          benefitHouseholds: toInt(m.V),
          benefitVillages: cleanStr(m.W),
          remarks: cleanStr(m.X),
        };
      }

      parsedStorage.push(entry);
    });
  };

  parseCkStorageSheet("CK003");
  parseCkStorageSheet("CK004");
  parseCkStorageSheet("CK005");
  parseCkStorageSheet("CK006");
  parseCkStorageSheet("CK007");

  // 7. Parse CK002 (Water Problems)
  interface ParsedProblem {
    rowNumber: number;
    seqNo: string | null;
    problemAreaDesc: string | null;
    problemCategoryRaw: string;
    strategyRaw: string | null;
    mooNo: number | null;
    villageName: string | null;
    affectedAreaRai: number | null;
    affectedHouseholds: number | null;
    affectedResidential: number | null;
    affectedCropsRai: number | null;
    affectedLivestock: number | null;
    occurrencePeriod: string | null;
    durationDays: number | null;
    durationMonths: number | null;
    remarks: string | null;
    lat: number | null;
    lng: number | null;
  }
  const parsedProblems: ParsedProblem[] = [];
  const ck002 = workbook.getWorksheet("CK002");
  if (ck002) {
    ck002.eachRow((row, rowNumber) => {
      if (rowNumber < 7) return;
      const m = rowToLetterMap(row);
      const desc = cleanStr(m.B);
      const cat = cleanStr(m.C);
      if (!desc && !cat) return;
      ckCounts.CK002++;
      parsedProblems.push({
        rowNumber,
        seqNo: cleanStr(m.A),
        problemAreaDesc: desc,
        problemCategoryRaw: cat || "อื่นๆ",
        strategyRaw: cleanStr(m.D),
        mooNo: toInt(m.E),
        villageName: cleanStr(m.F),
        affectedAreaRai: toFloat(m.G),
        affectedHouseholds: toInt(m.H),
        affectedResidential: toInt(m.I),
        affectedCropsRai: toFloat(m.J),
        affectedLivestock: toInt(m.K),
        occurrencePeriod: cleanStr(m.L),
        durationDays: toInt(m.M),
        durationMonths: toFloat(m.N),
        remarks: cleanStr(m.O),
        lat: toFloat(m.P),
        lng: toFloat(m.Q),
      });
    });
  }

  // 8. Parse Project Bank
  interface ParsedProject {
    rowNumber: number;
    strategyRaw: string | null;
    seqNo: string | null;
    projectName: string;
    projectDetail: string | null;
    waterSourceName: string | null;
    villageNo: string | null;
    villageName: string | null;
    lat: number | null;
    lng: number | null;
    budgetYear: number | null;
    budgetAmount: number;
    expectedBenefit: string | null;
    responsibleAgency: string | null;
    supportingAgency: string | null;
    remarks: string | null;
  }
  const parsedProjects: ParsedProject[] = [];
  const pbSheet = workbook.getWorksheet("Project Bank");
  if (pbSheet) {
    pbSheet.eachRow((row, rowNumber) => {
      if (rowNumber < 3) return;
      const m = rowToLetterMap(row);
      const projectName = cleanStr(m.C);
      if (!projectName) return;
      parsedProjects.push({
        rowNumber,
        strategyRaw: cleanStr(m.A),
        seqNo: cleanStr(m.B),
        projectName,
        projectDetail: cleanStr(m.D),
        waterSourceName: cleanStr(m.E),
        villageNo: cleanStr(m.F),
        villageName: cleanStr(m.G),
        lat: toFloat(m.H),
        lng: toFloat(m.I),
        budgetYear: toInt(m.J),
        budgetAmount: toFloat(m.K) ?? 0,
        expectedBenefit: cleanStr(m.L),
        responsibleAgency: cleanStr(m.M),
        supportingAgency: cleanStr(m.N),
        remarks: cleanStr(m.O),
      });
    });
  }

  // Check STATUS parity warnings
  for (const [ckCode, expected] of Object.entries(statusExpected)) {
    if (ckCode in ckCounts && ckCounts[ckCode] !== expected) {
      issues.push({
        sheetName: "STATUS",
        severity: "WARNING",
        fieldName: ckCode,
        rawValue: `expected=${expected}, parsed=${ckCounts[ckCode]}`,
        message: `STATUS count mismatch for ${ckCode}: sheet says ${expected}, parsed ${ckCounts[ckCode]} rows`,
      });
    }
  }

  console.log(
    `   Parsed: WaterSources=${parsedWaterSources.length}, Storage(CK003-007)=${parsedStorage.length}, Problems(CK002)=${parsedProblems.length}, Projects=${parsedProjects.length}`,
  );
  console.log(`   CK Breakdown:`, ckCounts);

  if (!options.commit) {
    stats.warnings = issues.filter((i) => i.severity === "WARNING").length;
    stats.errors = issues.filter((i) => i.severity === "ERROR").length;
    console.log(`   Warnings: ${stats.warnings}, Errors: ${stats.errors}`);
    for (const iss of issues.slice(0, 10)) {
      console.log(`     [${iss.severity}] ${iss.sheetName}${iss.rowNumber ? `#${iss.rowNumber}` : ""}: ${iss.message}`);
    }
    console.log(`   ℹ️  Dry-run complete (no DB changes made). Pass --commit to write to PostgreSQL.`);
    return {
      fileName,
      templateVariant,
      mode: "DRY-RUN",
      province: defaultLoc.province,
      district: defaultLoc.district,
      subdistrict: defaultLoc.subdistrict,
      parsed: {
        waterSources: parsedWaterSources.length,
        storageEntries: parsedStorage.length,
        problems: parsedProblems.length,
        projects: parsedProjects.length,
        villages: parsedVillages.length,
      },
      ckCounts,
      stats,
      issues: issues.slice(0, 100),
    };
  }

  let committedBatchId: number | undefined;

  // Build map of storage volume by ec5_uuid so water_sources.volume_m3 stays synced
  const storageVolByUuid = new Map<string, number>();
  for (const st of parsedStorage) {
    if (st.ec5Uuid && st.sheetName !== "CK006") {
      storageVolByUuid.set(st.ec5Uuid, (storageVolByUuid.get(st.ec5Uuid) ?? 0) + st.storageVolumeM3);
    }
  }

  // Transactional per-Tambon commit
  await prisma.$transaction(
    async (tx) => {
      const { subdistrict } = await ensureLocationHierarchy(
        tx,
        defaultLoc.province,
        defaultLoc.district,
        defaultLoc.subdistrict,
      );

      const batch = await tx.importBatch.create({
        data: {
          sourceType: "CK_EXCEL",
          fileName,
          fileHash,
          subdistrictId: subdistrict.id,
          mode: "COMMIT",
          status: "SUCCESS",
        },
      });
      committedBatchId = batch.id;

      // Upsert villages from รหัสลุ่มน้ำ
      for (const v of parsedVillages) {
        await ensureVillage(tx, subdistrict.id, v.mooNo, v.nameTh, {
          mainCode: v.mainCode,
          mainName: v.mainName,
          subCode: v.subCode,
          subName: v.subName,
        });
        stats.villagesSynced++;
      }

      // Upsert water_sources
      const waterSourceIdByUuid = new Map<string, { id: number; waterTypeId: number | null; waterTypeRaw: string | null }>();
      for (const ws of parsedWaterSources) {
        const loc = await ensureLocationHierarchy(tx, ws.province, ws.district, ws.subdistrict);
        const village = await ensureVillage(tx, loc.subdistrict.id, ws.mooNo, ws.villageName);
        const waterTypeId = await resolveWaterTypeId(tx, ws.waterTypeRaw);
        const resolvedVolume = storageVolByUuid.get(ws.ec5Uuid) ?? ws.rawVolume ?? 0;
        const isDeleted = deletedUuids.has(ws.ec5Uuid);

        const existing = await tx.waterSource.findUnique({ where: { ec5Uuid: ws.ec5Uuid } });
        if (existing && existing.isManuallyEdited && !options.force) {
          stats.waterSourcesSkippedManual++;
          waterSourceIdByUuid.set(ws.ec5Uuid, {
            id: existing.id,
            waterTypeId: existing.waterTypeId,
            waterTypeRaw: existing.waterTypeRaw,
          });
          continue;
        }

        const saved = await tx.waterSource.upsert({
          where: { ec5Uuid: ws.ec5Uuid },
          update: {
            subdistrictId: loc.subdistrict.id,
            villageId: village?.id ?? null,
            waterTypeId,
            waterTypeRaw: ws.waterTypeRaw,
            subType: ws.subType,
            mooNo: ws.mooNo,
            villageNameRaw: ws.villageName,
            waterName: ws.waterName,
            widthM: ws.widthM,
            lengthM: ws.lengthM,
            depthM: ws.depthM,
            volumeM3: resolvedVolume,
            usage: ws.usage,
            usageDesc: ws.usageDesc,
            problemText: ws.problemText,
            lat: ws.lat,
            lng: ws.lng,
            epicollectProject: ws.epicollectProject,
            originalImageUrl: ws.originalImageUrl,
            imageSyncStatus:
              ws.originalImageUrl && existing?.originalImageUrl === ws.originalImageUrl && existing?.imageSyncStatus === "SYNCED"
                ? "SYNCED"
                : ws.originalImageUrl
                  ? "PENDING"
                  : "NONE",
            sourceOrigin: ws.sourceOrigin,
            deletedAt: isDeleted ? new Date() : null,
            importBatchId: batch.id,
            ec5CreatedAt: ws.ec5CreatedAt,
            ec5UploadedAt: ws.ec5UploadedAt,
          },
          create: {
            ec5Uuid: ws.ec5Uuid,
            subdistrictId: loc.subdistrict.id,
            villageId: village?.id ?? null,
            waterTypeId,
            waterTypeRaw: ws.waterTypeRaw,
            subType: ws.subType,
            mooNo: ws.mooNo,
            villageNameRaw: ws.villageName,
            waterName: ws.waterName,
            widthM: ws.widthM,
            lengthM: ws.lengthM,
            depthM: ws.depthM,
            volumeM3: resolvedVolume,
            usage: ws.usage,
            usageDesc: ws.usageDesc,
            problemText: ws.problemText,
            lat: ws.lat,
            lng: ws.lng,
            epicollectProject: ws.epicollectProject,
            originalImageUrl: ws.originalImageUrl,
            imageSyncStatus: ws.originalImageUrl ? "PENDING" : "NONE",
            sourceOrigin: ws.sourceOrigin,
            deletedAt: isDeleted ? new Date() : null,
            importBatchId: batch.id,
            ec5CreatedAt: ws.ec5CreatedAt,
            ec5UploadedAt: ws.ec5UploadedAt,
          },
        });

        await setPointGeometry(tx, "water_sources", saved.id, ws.lat, ws.lng);
        waterSourceIdByUuid.set(ws.ec5Uuid, {
          id: saved.id,
          waterTypeId,
          waterTypeRaw: ws.waterTypeRaw,
        });
        stats.waterSourcesUpserted++;
        if (isDeleted) stats.waterSourcesSoftDeleted++;
      }

      // Upsert water_storage_entries (CK003–CK007)
      // Note: CK003, CK004, CK005, CK007 contribute to dashboard storage (matching v1 KPISection comment)
      for (const st of parsedStorage) {
        const linked = st.ec5Uuid ? waterSourceIdByUuid.get(st.ec5Uuid) : undefined;
        const village = await ensureVillage(tx, subdistrict.id, st.mooNo, st.villageName, {
          mainCode: st.mainWatershedCode,
          mainName: st.mainWatershedName,
          subCode: st.subWatershedCode,
          subName: st.subWatershedName,
        });

        const fallbackTypeRaw =
          linked?.waterTypeRaw ||
          (st.sheetName === "CK003"
            ? "ลำห้วย/คลอง/ลำประโดง/ลำธาร/แม่น้ำ/เหมืองดิน"
            : st.sheetName === "CK005"
              ? "อาคารชลศาสตร์"
              : st.sheetName === "CK006"
                ? "บ่อบาดาล/บ่อโยก"
                : st.sheetName === "CK007"
                  ? "ระบบประปาหมู่บ้าน"
                  : st.subType || "อ่างเก็บน้ำ");

        const waterTypeId = linked?.waterTypeId ?? (await resolveWaterTypeId(tx, fallbackTypeRaw));
        const rowHash = makeHash([
          "CK_STORAGE",
          subdistrict.id,
          st.sheetName,
          st.ec5Uuid || `${st.seqNo}-${st.waterName}-${st.rowNumber}`,
        ]);

        await tx.waterStorageEntry.upsert({
          where: { externalRowHash: rowHash },
          update: {
            waterSourceId: linked?.id ?? null,
            ec5Uuid: st.ec5Uuid,
            subdistrictId: subdistrict.id,
            villageId: village?.id ?? null,
            waterTypeId,
            waterTypeRaw: fallbackTypeRaw,
            sourceSheet: st.sheetName,
            seqNo: st.seqNo,
            waterName: st.waterName,
            workCode: st.workCode,
            workCategory: st.workCategory,
            subType: st.subType,
            projectType: st.projectType,
            responsibleAgency: st.responsibleAgency,
            conditionStatus: st.conditionStatus,
            remediationPlan: st.remediationPlan,
            mainWatershedCode: st.mainWatershedCode,
            mainWatershedName: st.mainWatershedName,
            subWatershedCode: st.subWatershedCode,
            subWatershedName: st.subWatershedName,
            widthM: st.widthM,
            lengthM: st.lengthM,
            depthM: st.depthM,
            surfaceAreaRai: st.surfaceAreaRai,
            storageVolumeM3: st.storageVolumeM3,
            officialStorageVolumeM3: st.officialStorageVolumeM3,
            boreholeDiameterInch: st.boreholeDiameterInch,
            tankCapacityM3: st.tankCapacityM3,
            rawWaterOrigin: st.rawWaterOrigin,
            flowStatus: st.flowStatus,
            flowPeriod: st.flowPeriod,
            benefitRai: st.benefitRai,
            benefitHouseholds: st.benefitHouseholds,
            benefitVillages: st.benefitVillages,
            remarks: st.remarks,
            deletedAt: st.ec5Uuid && deletedUuids.has(st.ec5Uuid) ? new Date() : null,
            importBatchId: batch.id,
          },
          create: {
            waterSourceId: linked?.id ?? null,
            ec5Uuid: st.ec5Uuid,
            subdistrictId: subdistrict.id,
            villageId: village?.id ?? null,
            waterTypeId,
            waterTypeRaw: fallbackTypeRaw,
            sourceSheet: st.sheetName,
            seqNo: st.seqNo,
            waterName: st.waterName,
            workCode: st.workCode,
            workCategory: st.workCategory,
            subType: st.subType,
            projectType: st.projectType,
            responsibleAgency: st.responsibleAgency,
            conditionStatus: st.conditionStatus,
            remediationPlan: st.remediationPlan,
            mainWatershedCode: st.mainWatershedCode,
            mainWatershedName: st.mainWatershedName,
            subWatershedCode: st.subWatershedCode,
            subWatershedName: st.subWatershedName,
            widthM: st.widthM,
            lengthM: st.lengthM,
            depthM: st.depthM,
            surfaceAreaRai: st.surfaceAreaRai,
            storageVolumeM3: st.storageVolumeM3,
            officialStorageVolumeM3: st.officialStorageVolumeM3,
            boreholeDiameterInch: st.boreholeDiameterInch,
            tankCapacityM3: st.tankCapacityM3,
            rawWaterOrigin: st.rawWaterOrigin,
            flowStatus: st.flowStatus,
            flowPeriod: st.flowPeriod,
            benefitRai: st.benefitRai,
            benefitHouseholds: st.benefitHouseholds,
            benefitVillages: st.benefitVillages,
            remarks: st.remarks,
            externalRowHash: rowHash,
            deletedAt: st.ec5Uuid && deletedUuids.has(st.ec5Uuid) ? new Date() : null,
            importBatchId: batch.id,
          },
        });
        stats.storageEntriesUpserted++;
      }

      // Upsert CK002 water_problems
      for (const prob of parsedProblems) {
        const village = await ensureVillage(tx, subdistrict.id, prob.mooNo, prob.villageName);
        const categoryId = await resolveProblemCategoryId(tx, prob.problemCategoryRaw);
        const strategyId = await resolveStrategyId(tx, prob.strategyRaw);
        const rowHash = makeHash([
          "CK002",
          subdistrict.id,
          prob.seqNo,
          prob.problemCategoryRaw,
          prob.problemAreaDesc,
          prob.mooNo,
        ]);

        const saved = await tx.waterProblem.upsert({
          where: { externalRowHash: rowHash },
          update: {
            villageId: village?.id ?? null,
            problemCategoryId: categoryId,
            problemCategoryRaw: prob.problemCategoryRaw,
            strategyId,
            strategyRaw: prob.strategyRaw,
            seqNo: prob.seqNo,
            problemAreaDesc: prob.problemAreaDesc,
            mooNo: prob.mooNo,
            villageNameRaw: prob.villageName,
            affectedAreaRai: prob.affectedAreaRai,
            affectedHouseholds: prob.affectedHouseholds,
            affectedResidential: prob.affectedResidential,
            affectedCropsRai: prob.affectedCropsRai,
            affectedLivestock: prob.affectedLivestock,
            occurrencePeriod: prob.occurrencePeriod,
            durationDays: prob.durationDays,
            durationMonths: prob.durationMonths,
            remarks: prob.remarks,
            lat: prob.lat,
            lng: prob.lng,
            deletedAt: null,
            importBatchId: batch.id,
          },
          create: {
            subdistrictId: subdistrict.id,
            villageId: village?.id ?? null,
            problemCategoryId: categoryId,
            problemCategoryRaw: prob.problemCategoryRaw,
            strategyId,
            strategyRaw: prob.strategyRaw,
            seqNo: prob.seqNo,
            problemAreaDesc: prob.problemAreaDesc,
            mooNo: prob.mooNo,
            villageNameRaw: prob.villageName,
            affectedAreaRai: prob.affectedAreaRai,
            affectedHouseholds: prob.affectedHouseholds,
            affectedResidential: prob.affectedResidential,
            affectedCropsRai: prob.affectedCropsRai,
            affectedLivestock: prob.affectedLivestock,
            occurrencePeriod: prob.occurrencePeriod,
            durationDays: prob.durationDays,
            durationMonths: prob.durationMonths,
            remarks: prob.remarks,
            lat: prob.lat,
            lng: prob.lng,
            externalRowHash: rowHash,
            importBatchId: batch.id,
          },
        });

        await setPointGeometry(tx, "water_problems", saved.id, prob.lat, prob.lng);
        stats.problemsUpserted++;
      }

      // Upsert Project Bank
      for (const proj of parsedProjects) {
        const village = await ensureVillage(tx, subdistrict.id, toInt(proj.villageNo), proj.villageName);
        const strategyId = await resolveStrategyId(tx, proj.strategyRaw);
        const rowHash = makeHash([
          "PROJECT_BANK",
          subdistrict.id,
          proj.seqNo,
          proj.projectName,
          proj.budgetYear,
        ]);

        const saved = await tx.project.upsert({
          where: { externalRowHash: rowHash },
          update: {
            villageId: village?.id ?? null,
            strategyId,
            strategyRaw: proj.strategyRaw,
            seqNo: proj.seqNo,
            projectName: proj.projectName,
            projectDetail: proj.projectDetail,
            waterSourceName: proj.waterSourceName,
            villageNo: proj.villageNo,
            villageNameRaw: proj.villageName,
            budgetYear: proj.budgetYear,
            budgetAmount: proj.budgetAmount,
            expectedBenefit: proj.expectedBenefit,
            responsibleAgency: proj.responsibleAgency,
            supportingAgency: proj.supportingAgency,
            remarks: proj.remarks,
            lat: proj.lat,
            lng: proj.lng,
            deletedAt: null,
            importBatchId: batch.id,
          },
          create: {
            subdistrictId: subdistrict.id,
            villageId: village?.id ?? null,
            strategyId,
            strategyRaw: proj.strategyRaw,
            seqNo: proj.seqNo,
            projectName: proj.projectName,
            projectDetail: proj.projectDetail,
            waterSourceName: proj.waterSourceName,
            villageNo: proj.villageNo,
            villageNameRaw: proj.villageName,
            budgetYear: proj.budgetYear,
            budgetAmount: proj.budgetAmount,
            expectedBenefit: proj.expectedBenefit,
            responsibleAgency: proj.responsibleAgency,
            supportingAgency: proj.supportingAgency,
            remarks: proj.remarks,
            lat: proj.lat,
            lng: proj.lng,
            externalRowHash: rowHash,
            importBatchId: batch.id,
          },
        });

        await setPointGeometry(tx, "projects", saved.id, proj.lat, proj.lng);
        stats.projectsUpserted++;
      }

      // Optional Baselines: CK008, CK009, CK010, CK011 (skipping CK001 PII)
      if (options.includeBaselines) {
        const ck008 = workbook.getWorksheet("CK008");
        if (ck008) {
          const rows: Array<Record<string, string>> = [];
          ck008.eachRow((r, n) => {
            if (n >= 7) rows.push(rowToLetterMap(r));
          });
          for (const m of rows) {
            const mooNo = toInt(m.B);
            const villageName = cleanStr(m.C);
            if (mooNo == null || !villageName) continue;
            await tx.tambonDemographic.upsert({
              where: { subdistrictId_mooNo: { subdistrictId: subdistrict.id, mooNo } },
              update: {
                villageName,
                households: toInt(m.D),
                maleCount: toInt(m.E),
                femaleCount: toInt(m.F),
                totalCount: toInt(m.G),
                remarks: cleanStr(m.H),
                importBatchId: batch.id,
              },
              create: {
                subdistrictId: subdistrict.id,
                mooNo,
                villageName,
                households: toInt(m.D),
                maleCount: toInt(m.E),
                femaleCount: toInt(m.F),
                totalCount: toInt(m.G),
                remarks: cleanStr(m.H),
                importBatchId: batch.id,
              },
            });
            stats.baselinesSynced++;
          }
        }

        const ck009 = workbook.getWorksheet("CK009");
        if (ck009) {
          const rows: Array<Record<string, string>> = [];
          ck009.eachRow((r, n) => {
            if (n >= 7) rows.push(rowToLetterMap(r));
          });
          for (const m of rows) {
            const mooNo = toInt(m.B);
            const villageName = cleanStr(m.C);
            if (mooNo == null || !villageName) continue;
            await tx.tambonAgriculture.upsert({
              where: { subdistrictId_mooNo: { subdistrictId: subdistrict.id, mooNo } },
              update: {
                villageName,
                riceRai: toFloat(m.D),
                cassavaRai: toFloat(m.E),
                rubberRai: toFloat(m.F),
                remarks: cleanStr(m.H),
                importBatchId: batch.id,
              },
              create: {
                subdistrictId: subdistrict.id,
                mooNo,
                villageName,
                riceRai: toFloat(m.D),
                cassavaRai: toFloat(m.E),
                rubberRai: toFloat(m.F),
                remarks: cleanStr(m.H),
                importBatchId: batch.id,
              },
            });
            stats.baselinesSynced++;
          }
        }

        const ck010 = workbook.getWorksheet("CK010");
        if (ck010) {
          const rows: Array<Record<string, string>> = [];
          ck010.eachRow((r, n) => {
            if (n >= 7) rows.push(rowToLetterMap(r));
          });
          for (const m of rows) {
            const mooNo = toInt(m.B);
            const villageName = cleanStr(m.C);
            if (mooNo == null || !villageName) continue;
            await tx.tambonLivestock.upsert({
              where: { subdistrictId_mooNo: { subdistrictId: subdistrict.id, mooNo } },
              update: {
                villageName,
                chicken: toInt(m.D),
                duck: toInt(m.E),
                pig: toInt(m.F),
                buffalo: toInt(m.G),
                cattle: toInt(m.H),
                goat: toInt(m.I),
                remarks: cleanStr(m.K),
                importBatchId: batch.id,
              },
              create: {
                subdistrictId: subdistrict.id,
                mooNo,
                villageName,
                chicken: toInt(m.D),
                duck: toInt(m.E),
                pig: toInt(m.F),
                buffalo: toInt(m.G),
                cattle: toInt(m.H),
                goat: toInt(m.I),
                remarks: cleanStr(m.K),
                importBatchId: batch.id,
              },
            });
            stats.baselinesSynced++;
          }
        }

        const ck011 = workbook.getWorksheet("CK011");
        if (ck011) {
          const h5 = rowToLetterMap(ck011.getRow(5));
          const hasCoords = (h5.G ?? "").includes("พิกัด");
          const rows: Array<Record<string, string>> = [];
          ck011.eachRow((r, n) => {
            if (n >= 7) rows.push(rowToLetterMap(r));
          });
          for (const m of rows) {
            const name = cleanStr(m.B);
            if (!name) continue;
            const lat = hasCoords ? toFloat(m.G) : null;
            const lng = hasCoords ? toFloat(m.H) : null;
            const remarks = cleanStr(hasCoords ? m.I : m.G);
            const rowHash = makeHash(["CK011", subdistrict.id, m.A, name]);
            const saved = await tx.tambonFacility.upsert({
              where: { externalRowHash: rowHash },
              update: {
                seqNo: cleanStr(m.A),
                name,
                facilityType: cleanStr(m.C),
                staffCount: toInt(m.D),
                mooNo: toInt(m.E),
                villageName: cleanStr(m.F),
                lat,
                lng,
                remarks,
                importBatchId: batch.id,
              },
              create: {
                subdistrictId: subdistrict.id,
                seqNo: cleanStr(m.A),
                name,
                facilityType: cleanStr(m.C),
                staffCount: toInt(m.D),
                mooNo: toInt(m.E),
                villageName: cleanStr(m.F),
                lat,
                lng,
                remarks,
                externalRowHash: rowHash,
                importBatchId: batch.id,
              },
            });
            await setPointGeometry(tx, "tambon_facilities", saved.id, lat, lng);
            stats.baselinesSynced++;
          }
        }
      }

      stats.warnings = issues.filter((i) => i.severity === "WARNING").length;
      stats.errors = issues.filter((i) => i.severity === "ERROR").length;

      if (issues.length > 0) {
        await tx.importIssue.createMany({
          data: issues.map((iss) => ({
            batchId: batch.id,
            sheetName: iss.sheetName,
            rowNumber: iss.rowNumber ?? null,
            severity: iss.severity,
            fieldName: iss.fieldName ?? null,
            rawValue: iss.rawValue ?? null,
            message: iss.message,
          })),
        });
      }

      await tx.importBatch.update({
        where: { id: batch.id },
        data: {
          status: stats.errors > 0 ? "PARTIAL" : "SUCCESS",
          statsJson: { ...stats, ckCounts, templateVariant },
        },
      });
    },
    { timeout: 180000, maxWait: 30000 },
  );

  console.log(`   ✅ Committed successfully:`, stats);
  return {
    fileName,
    templateVariant,
    mode: "COMMIT",
    province: defaultLoc.province,
    district: defaultLoc.district,
    subdistrict: defaultLoc.subdistrict,
    parsed: {
      waterSources: parsedWaterSources.length,
      storageEntries: parsedStorage.length,
      problems: parsedProblems.length,
      projects: parsedProjects.length,
      villages: parsedVillages.length,
    },
    ckCounts,
    stats,
    batchId: committedBatchId,
    issues: issues.slice(0, 100),
  };
}

function collectXlsxFiles(targetPath: string): string[] {
  const stat = fs.statSync(targetPath);
  if (!stat.isDirectory()) {
    return [targetPath];
  }

  const found: string[] = [];
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      found.push(...collectXlsxFiles(full));
    } else if (
      entry.isFile() &&
      entry.name.toLowerCase().endsWith(".xlsx") &&
      !entry.name.startsWith("~$") &&
      !entry.name.startsWith("เทส") &&
      !entry.name.toLowerCase().startsWith("test")
    ) {
      found.push(full);
    }
  }
  return found.sort();
}

async function main() {
  const args = process.argv.slice(2);
  const inputIdx = args.indexOf("--input");
  const inputPath =
    (inputIdx !== -1 ? args[inputIdx + 1] : undefined) ||
    process.env.IMPORTS_DIR ||
    "/data/imports";

  const commit = args.includes("--commit");
  const force = args.includes("--force");
  const includeBaselines = !args.includes("--no-baselines");

  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input path not found: ${inputPath}`);
  }

  const files = collectXlsxFiles(inputPath);

  if (files.length === 0) {
    console.log(`⚠️  No .xlsx files found in ${inputPath}`);
    return;
  }

  console.log(`🚀 CK Workbook Migration Tool — Found ${files.length} workbook(s)`);
  let succeeded = 0;
  const failedFiles: Array<{ file: string; error: string }> = [];

  for (const file of files) {
    try {
      await importWorkbook(file, { commit, force, includeBaselines });
      succeeded++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`❌ Failed to import ${path.basename(file)}: ${msg}`);
      failedFiles.push({ file: path.basename(file), error: msg });
    }
  }

  console.log(`\n🏁 Batch Summary: succeeded=${succeeded}/${files.length}, failed=${failedFiles.length}`);
  if (failedFiles.length > 0) {
    console.log("Failed files:");
    for (const f of failedFiles) {
      console.log(`  - ${f.file}: ${f.error}`);
    }
  }
}

const isDirectRun =
  typeof process.argv[1] === "string" &&
  /importCk\.(ts|js)$/i.test(process.argv[1]);

if (isDirectRun) {
  main()
    .catch((err) => {
      console.error("❌ CK import failed:", err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
