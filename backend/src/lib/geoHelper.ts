import { Prisma, PrismaClient } from "@prisma/client";

type DbClient = PrismaClient | Prisma.TransactionClient;

export function cleanThaiPlace(raw: unknown): string {
  if (raw == null) return "";
  return String(raw)
    .trim()
    .replace(/^(จังหวัด|จ\.|อำเภอ|อ\.|เทศบาลตำบล|ทต\.|อบต\.|ตำบล|ต\.)\s*/u, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanStr(raw: unknown): string | null {
  if (raw == null) return null;
  const s = String(raw).replace(/\r\n/g, "\n").trim();
  return s.length > 0 ? s : null;
}

export function toFloat(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).replace(/,/g, "").trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function toInt(raw: unknown): number | null {
  const f = toFloat(raw);
  return f == null ? null : Math.round(f);
}

export function isValidThailandCoord(lat: number | null, lng: number | null): boolean {
  if (lat == null || lng == null) return false;
  return lat >= 5.0 && lat <= 21.0 && lng >= 97.0 && lng <= 106.0;
}

export function extractEpicollectProject(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/five\.epicollect\.net\/api\/media\/([^/?#]+)/i);
  return match ? match[1] : null;
}

export function resolvePublicImageUrl(
  localPath: string | null,
  originalUrl: string | null,
  syncStatus?: string | null,
): string {
  if (localPath) {
    return localPath.startsWith("/") ? localPath : `/media/${localPath}`;
  }
  if (syncStatus === "FAILED" || syncStatus === "PLACEHOLDER") {
    return "";
  }
  return originalUrl ?? "";
}

export async function ensureLocationHierarchy(
  db: DbClient,
  provinceNameRaw: string,
  districtNameRaw: string,
  subdistrictNameRaw: string,
) {
  const provinceName = cleanThaiPlace(provinceNameRaw) || "ไม่ระบุจังหวัด";
  const districtName = cleanThaiPlace(districtNameRaw) || "ไม่ระบุอำเภอ";
  const subdistrictName = cleanThaiPlace(subdistrictNameRaw) || "ไม่ระบุตำบล";

  const province = await db.province.upsert({
    where: { nameTh: provinceName },
    update: {},
    create: { nameTh: provinceName },
  });

  const district = await db.district.upsert({
    where: { provinceId_nameTh: { provinceId: province.id, nameTh: districtName } },
    update: {},
    create: { provinceId: province.id, nameTh: districtName },
  });

  const subdistrict = await db.subdistrict.upsert({
    where: { districtId_nameTh: { districtId: district.id, nameTh: subdistrictName } },
    update: {},
    create: { districtId: district.id, nameTh: subdistrictName },
  });

  return { province, district, subdistrict };
}

export async function ensureVillage(
  db: DbClient,
  subdistrictId: number,
  mooNo: number | null,
  villageNameRaw: string | null,
  watershed?: {
    mainCode?: string | null;
    mainName?: string | null;
    subCode?: string | null;
    subName?: string | null;
  },
) {
  if (mooNo == null || mooNo <= 0) return null;
  const canonicalName = cleanStr(villageNameRaw)?.replace(/^บ้าน/u, "").trim() || `หมู่ที่ ${mooNo}`;

  const existing = await db.village.findUnique({
    where: { subdistrictId_mooNo: { subdistrictId, mooNo } },
  });

  if (existing) {
    const updateData: Prisma.VillageUpdateInput = {};
    if (watershed?.mainCode && !existing.mainWatershedCode) updateData.mainWatershedCode = watershed.mainCode;
    if (watershed?.mainName && !existing.mainWatershedName) updateData.mainWatershedName = watershed.mainName;
    if (watershed?.subCode && !existing.subWatershedCode) updateData.subWatershedCode = watershed.subCode;
    if (watershed?.subName && !existing.subWatershedName) updateData.subWatershedName = watershed.subName;

    if (Object.keys(updateData).length > 0) {
      return db.village.update({ where: { id: existing.id }, data: updateData });
    }
    return existing;
  }

  return db.village.create({
    data: {
      subdistrictId,
      mooNo,
      nameTh: canonicalName,
      mainWatershedCode: watershed?.mainCode ?? null,
      mainWatershedName: watershed?.mainName ?? null,
      subWatershedCode: watershed?.subCode ?? null,
      subWatershedName: watershed?.subName ?? null,
    },
  });
}

const WATER_TYPE_SYNONYMS: Record<string, string> = {
  สระ: "สระน้ำ/บ่อน้ำ/แก้มลิง (มนุษย์สร้าง)",
  สระน้ำ: "สระน้ำ/บ่อน้ำ/แก้มลิง (มนุษย์สร้าง)",
  บ่อน้ำ: "สระน้ำ/บ่อน้ำ/แก้มลิง (มนุษย์สร้าง)",
  แก้มลิง: "สระน้ำ/บ่อน้ำ/แก้มลิง (มนุษย์สร้าง)",
  หนอง: "หนอง/บึง/กุด",
  หนองน้ำ: "หนอง/บึง/กุด",
  บึง: "หนอง/บึง/กุด",
  กุด: "หนอง/บึง/กุด",
  ฝาย: "อาคารชลศาสตร์",
  สถานีสูบน้ำไฟฟ้า: "อาคารชลศาสตร์",
  ลำห้วย: "ลำห้วย/คลอง/ลำประโดง/ลำธาร/แม่น้ำ/เหมืองดิน",
  คลอง: "ลำห้วย/คลอง/ลำประโดง/ลำธาร/แม่น้ำ/เหมืองดิน",
  แม่น้ำ: "ลำห้วย/คลอง/ลำประโดง/ลำธาร/แม่น้ำ/เหมืองดิน",
  น้ำบาดาล: "บ่อบาดาล/บ่อโยก",
  ประปาหมู่บ้าน: "ระบบประปาหมู่บ้าน",
};

const PROBLEM_CATEGORY_SYNONYMS: Record<string, string> = {
  น้ำเพื่อการเกษร: "น้ำเพื่อการผลิต",
  น้ำเพื่อการเกษตร: "น้ำเพื่อการผลิต",
};

export function normalizeWaterTypeName(rawType: string | null): string | null {
  const cleaned = cleanStr(rawType);
  if (!cleaned || cleaned === "-" || cleaned === ",") return null;
  const primary = cleaned.split(",")[0].trim();
  if (!primary || primary === "-") return null;
  return WATER_TYPE_SYNONYMS[primary] ?? primary;
}

export function normalizeProblemCategoryName(rawProblem: string | null): string | null {
  const cleaned = cleanStr(rawProblem);
  if (!cleaned || cleaned === "-" || cleaned === ",") return null;
  return PROBLEM_CATEGORY_SYNONYMS[cleaned] ?? cleaned;
}

export async function resolveWaterTypeId(db: DbClient, rawType: string | null): Promise<number | null> {
  const normalized = normalizeWaterTypeName(rawType);
  if (!normalized) return null;
  const existing = await db.waterType.findUnique({ where: { nameTh: normalized } });
  return existing ? existing.id : null;
}

export async function resolveProblemCategoryId(db: DbClient, rawProblem: string | null): Promise<number | null> {
  const normalized = normalizeProblemCategoryName(rawProblem);
  if (!normalized) return null;
  const existing = await db.problemCategory.findUnique({ where: { nameTh: normalized } });
  return existing ? existing.id : null;
}

export async function resolveStrategyId(db: DbClient, rawStrategy: string | null): Promise<number | null> {
  const cleaned = cleanStr(rawStrategy);
  if (!cleaned) return null;

  const numMatch = cleaned.match(/ยุทธศาสตร์.*?(\d+)/u);
  if (numMatch) {
    const strategyNo = Number(numMatch[1]);
    const byNo = await db.strategy.findUnique({ where: { strategyNo } });
    if (byNo) return byNo.id;
  }

  const byName = await db.strategy.findUnique({ where: { nameTh: cleaned } });
  return byName ? byName.id : null;
}

export async function setPointGeometry(
  db: DbClient,
  table: "water_sources" | "water_problems" | "projects" | "tambon_facilities",
  id: number,
  lat: number | null,
  lng: number | null,
) {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
  if (table === "water_sources") {
    await db.$executeRaw`UPDATE water_sources SET geom = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326) WHERE id = ${id}`;
  } else if (table === "water_problems") {
    await db.$executeRaw`UPDATE water_problems SET geom = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326) WHERE id = ${id}`;
  } else if (table === "projects") {
    await db.$executeRaw`UPDATE projects SET geom = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326) WHERE id = ${id}`;
  } else if (table === "tambon_facilities") {
    await db.$executeRaw`UPDATE tambon_facilities SET geom = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326) WHERE id = ${id}`;
  }
}
