import "dotenv/config";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { prisma } from "../lib/prisma.js";
import {
  cleanStr,
  cleanThaiPlace,
  ensureLocationHierarchy,
  ensureVillage,
  extractEpicollectProject,
  resolveProblemCategoryId,
  resolveStrategyId,
  resolveWaterTypeId,
  setPointGeometry,
  toFloat,
  toInt,
} from "../lib/geoHelper.js";

function makeHash(parts: Array<string | number | null | undefined>): string {
  return crypto
    .createHash("sha256")
    .update(parts.map((p) => String(p ?? "").trim()).join("|"))
    .digest("hex");
}

async function fetchAllRows(supabase: any, table: string): Promise<any[]> {
  const PAGE_SIZE = 1000;
  let all: any[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw error;
    if (!data || data.length === 0) break;

    all = all.concat(data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return all;
}

async function main() {
  const url = process.env.LEGACY_SUPABASE_URL;
  const key = process.env.LEGACY_SUPABASE_KEY;
  const commit = process.argv.includes("--commit");

  if (!url || !key) {
    throw new Error(
      "Missing LEGACY_SUPABASE_URL or LEGACY_SUPABASE_KEY in environment (.env). Set them before running import:supabase.",
    );
  }

  console.log(`🔌 Connecting to legacy Supabase: ${url} [${commit ? "COMMIT" : "DRY-RUN"}]`);
  const supabase = createClient(url, key);

  const [waterSources, waterStorage, waterProblems, projectBank] = await Promise.all([
    fetchAllRows(supabase, "water_sources"),
    fetchAllRows(supabase, "water_storage"),
    fetchAllRows(supabase, "water_problems"),
    fetchAllRows(supabase, "project_bank"),
  ]);

  console.log("📊 Fetched legacy Supabase counts:", {
    water_sources: waterSources.length,
    water_storage: waterStorage.length,
    water_problems: waterProblems.length,
    project_bank: projectBank.length,
  });

  if (!commit) {
    console.log("ℹ️  Dry-run complete. Re-run with --commit to migrate all records into PostgreSQL.");
    return;
  }

  const batch = await prisma.importBatch.create({
    data: {
      sourceType: "SUPABASE",
      fileName: url,
      mode: "COMMIT",
      status: "SUCCESS",
    },
  });

  // Build volume map from water_storage by ec5_uuid
  const storageVolByUuid = new Map<string, number>();
  for (const s of waterStorage) {
    const uuid = cleanStr(s.ec5_uuid);
    if (uuid) {
      storageVolByUuid.set(uuid, (storageVolByUuid.get(uuid) ?? 0) + (toFloat(s.storage_volume) ?? 0));
    }
  }

  const wsIdByUuid = new Map<string, number>();

  for (const ws of waterSources) {
    const loc = await ensureLocationHierarchy(
      prisma,
      cleanThaiPlace(ws.province),
      cleanThaiPlace(ws.district),
      cleanThaiPlace(ws.subdistrict),
    );
    const mooNo = toInt(ws.moo);
    const village = await ensureVillage(prisma, loc.subdistrict.id, mooNo, cleanStr(ws.village));
    const waterTypeId = await resolveWaterTypeId(prisma, cleanStr(ws.water_type));
    const ec5Uuid = cleanStr(ws.ec5_uuid) || `supabase-ws-${ws.id}`;
    const imgUrl = cleanStr(ws.image);
    const lat = toFloat(ws.lat);
    const lng = toFloat(ws.lng);

    const saved = await prisma.waterSource.upsert({
      where: { ec5Uuid },
      update: {
        subdistrictId: loc.subdistrict.id,
        villageId: village?.id ?? null,
        waterTypeId,
        waterTypeRaw: cleanStr(ws.water_type),
        mooNo,
        villageNameRaw: cleanStr(ws.village),
        waterName: cleanStr(ws.water_name) || "ไม่ระบุชื่อแหล่งน้ำ",
        widthM: toFloat(ws.width),
        lengthM: toFloat(ws.length),
        depthM: toFloat(ws.depth),
        volumeM3: storageVolByUuid.get(ec5Uuid) ?? toFloat(ws.volume) ?? 0,
        usage: cleanStr(ws.usage),
        usageDesc: cleanStr(ws.usage_desc),
        problemText: cleanStr(ws.problem),
        lat,
        lng,
        sourceCode: cleanStr(ws.source_code),
        epicollectProject: extractEpicollectProject(imgUrl),
        originalImageUrl: imgUrl,
        imageSyncStatus: imgUrl ? "PENDING" : "NONE",
        sourceOrigin: "SUPABASE_MIGRATION",
        importBatchId: batch.id,
        ec5CreatedAt: ws.created_at ? new Date(ws.created_at) : null,
        ec5UploadedAt: ws.uploaded_at ? new Date(ws.uploaded_at) : null,
      },
      create: {
        ec5Uuid,
        subdistrictId: loc.subdistrict.id,
        villageId: village?.id ?? null,
        waterTypeId,
        waterTypeRaw: cleanStr(ws.water_type),
        mooNo,
        villageNameRaw: cleanStr(ws.village),
        waterName: cleanStr(ws.water_name) || "ไม่ระบุชื่อแหล่งน้ำ",
        widthM: toFloat(ws.width),
        lengthM: toFloat(ws.length),
        depthM: toFloat(ws.depth),
        volumeM3: storageVolByUuid.get(ec5Uuid) ?? toFloat(ws.volume) ?? 0,
        usage: cleanStr(ws.usage),
        usageDesc: cleanStr(ws.usage_desc),
        problemText: cleanStr(ws.problem),
        lat,
        lng,
        sourceCode: cleanStr(ws.source_code),
        epicollectProject: extractEpicollectProject(imgUrl),
        originalImageUrl: imgUrl,
        imageSyncStatus: imgUrl ? "PENDING" : "NONE",
        sourceOrigin: "SUPABASE_MIGRATION",
        importBatchId: batch.id,
        ec5CreatedAt: ws.created_at ? new Date(ws.created_at) : null,
        ec5UploadedAt: ws.uploaded_at ? new Date(ws.uploaded_at) : null,
      },
    });
    await setPointGeometry(prisma, "water_sources", saved.id, lat, lng);
    wsIdByUuid.set(ec5Uuid, saved.id);
  }

  for (const st of waterStorage) {
    const loc = await ensureLocationHierarchy(
      prisma,
      cleanThaiPlace(st.province),
      cleanThaiPlace(st.district),
      cleanThaiPlace(st.subdistrict),
    );
    const waterTypeId = await resolveWaterTypeId(prisma, cleanStr(st.water_type));
    const ec5Uuid = cleanStr(st.ec5_uuid);
    const rowHash = makeHash(["SUPABASE_STORAGE", st.id, ec5Uuid, st.source_sheet]);

    await prisma.waterStorageEntry.upsert({
      where: { externalRowHash: rowHash },
      update: {
        waterSourceId: ec5Uuid ? (wsIdByUuid.get(ec5Uuid) ?? null) : null,
        ec5Uuid,
        subdistrictId: loc.subdistrict.id,
        waterTypeId,
        waterTypeRaw: cleanStr(st.water_type),
        sourceSheet: cleanStr(st.source_sheet),
        storageVolumeM3: toFloat(st.storage_volume) ?? 0,
        importBatchId: batch.id,
      },
      create: {
        waterSourceId: ec5Uuid ? (wsIdByUuid.get(ec5Uuid) ?? null) : null,
        ec5Uuid,
        subdistrictId: loc.subdistrict.id,
        waterTypeId,
        waterTypeRaw: cleanStr(st.water_type),
        sourceSheet: cleanStr(st.source_sheet),
        storageVolumeM3: toFloat(st.storage_volume) ?? 0,
        externalRowHash: rowHash,
        importBatchId: batch.id,
      },
    });
  }

  for (const prob of waterProblems) {
    const loc = await ensureLocationHierarchy(
      prisma,
      cleanThaiPlace(prob.province),
      cleanThaiPlace(prob.district),
      cleanThaiPlace(prob.subdistrict),
    );
    const catRaw = cleanStr(prob.problem) || "อื่นๆ";
    const catId = await resolveProblemCategoryId(prisma, catRaw);
    const rowHash = makeHash(["SUPABASE_PROBLEM", prob.id, loc.subdistrict.id, catRaw]);

    await prisma.waterProblem.upsert({
      where: { externalRowHash: rowHash },
      update: {
        problemCategoryId: catId,
        problemCategoryRaw: catRaw,
        importBatchId: batch.id,
      },
      create: {
        subdistrictId: loc.subdistrict.id,
        problemCategoryId: catId,
        problemCategoryRaw: catRaw,
        externalRowHash: rowHash,
        importBatchId: batch.id,
      },
    });
  }

  for (const proj of projectBank) {
    const loc = await ensureLocationHierarchy(
      prisma,
      cleanThaiPlace(proj.province),
      cleanThaiPlace(proj.district),
      cleanThaiPlace(proj.subdistrict),
    );
    const strategyRaw = cleanStr(proj.strategy);
    const strategyId = await resolveStrategyId(prisma, strategyRaw);
    const village = await ensureVillage(
      prisma,
      loc.subdistrict.id,
      toInt(proj.village_no),
      cleanStr(proj.village_name),
    );
    const lat = toFloat(proj.lat);
    const lng = toFloat(proj.lng);
    const rowHash = makeHash(["SUPABASE_PROJECT", proj.id, loc.subdistrict.id, proj.project_name]);

    const saved = await prisma.project.upsert({
      where: { externalRowHash: rowHash },
      update: {
        villageId: village?.id ?? null,
        strategyId,
        strategyRaw,
        seqNo: cleanStr(proj.no),
        projectName: cleanStr(proj.project_name) || "ไม่ระบุชื่อโครงการ",
        projectDetail: cleanStr(proj.project_detail),
        waterSourceName: cleanStr(proj.water_source),
        villageNo: cleanStr(proj.village_no),
        villageNameRaw: cleanStr(proj.village_name),
        budgetYear: toInt(proj.year),
        budgetAmount: toFloat(proj.budget) ?? 0,
        expectedBenefit: cleanStr(proj.benefit),
        responsibleAgency: cleanStr(proj.responsible_agency),
        supportingAgency: cleanStr(proj.supporting_agency),
        lat,
        lng,
        importBatchId: batch.id,
      },
      create: {
        subdistrictId: loc.subdistrict.id,
        villageId: village?.id ?? null,
        strategyId,
        strategyRaw,
        seqNo: cleanStr(proj.no),
        projectName: cleanStr(proj.project_name) || "ไม่ระบุชื่อโครงการ",
        projectDetail: cleanStr(proj.project_detail),
        waterSourceName: cleanStr(proj.water_source),
        villageNo: cleanStr(proj.village_no),
        villageNameRaw: cleanStr(proj.village_name),
        budgetYear: toInt(proj.year),
        budgetAmount: toFloat(proj.budget) ?? 0,
        expectedBenefit: cleanStr(proj.benefit),
        responsibleAgency: cleanStr(proj.responsible_agency),
        supportingAgency: cleanStr(proj.supporting_agency),
        lat,
        lng,
        externalRowHash: rowHash,
        importBatchId: batch.id,
      },
    });
    await setPointGeometry(prisma, "projects", saved.id, lat, lng);
  }

  await prisma.importBatch.update({
    where: { id: batch.id },
    data: {
      statsJson: {
        waterSources: waterSources.length,
        waterStorage: waterStorage.length,
        waterProblems: waterProblems.length,
        projectBank: projectBank.length,
      },
    },
  });

  console.log("✅ Legacy Supabase migration complete!");
}

main()
  .catch((err) => {
    console.error("❌ Supabase import failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
