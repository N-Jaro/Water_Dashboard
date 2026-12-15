import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { prisma } from "../lib/prisma.js";

async function fetchAll(supabase: any, table: string, columns = "*"): Promise<any[]> {
  const PAGE_SIZE = 1000;
  const all: any[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return all;
}

async function main() {
  const url = process.env.LEGACY_SUPABASE_URL;
  const key = process.env.LEGACY_SUPABASE_KEY;
  if (!url || !key) {
    throw new Error("Missing LEGACY_SUPABASE_URL or LEGACY_SUPABASE_KEY");
  }

  const supabase = createClient(url, key);
  console.log(`🔍 Running read-only parity diff against Supabase (${url})...\n`);

  const [sbWater, sbStorage, sbProblems, sbProjects] = await Promise.all([
    fetchAll(supabase, "water_sources", "id,ec5_uuid,province,district,subdistrict,water_name,water_type,source_code"),
    fetchAll(supabase, "water_storage", "id,ec5_uuid,province,district,subdistrict,water_type,storage_volume,source_sheet"),
    fetchAll(supabase, "water_problems", "id,province,district,subdistrict,problem"),
    fetchAll(supabase, "project_bank", "id,province,district,subdistrict,project_name,budget,year,strategy"),
  ]);

  const [v2WaterAll, v2StorageAll, v2ProblemsAll, v2ProjectsAll] = await Promise.all([
    prisma.waterSource.findMany({
      include: {
        subdistrict: { include: { district: { include: { province: true } } } },
        waterType: true,
      },
    }),
    prisma.waterStorageEntry.findMany({
      where: {
        deletedAt: null,
        OR: [{ sourceSheet: null }, { sourceSheet: { in: ["CK003", "CK004", "CK005", "CK007"] } }],
      },
      include: {
        subdistrict: { include: { district: { include: { province: true } } } },
        waterType: true,
      },
    }),
    prisma.waterProblem.findMany({
      where: { deletedAt: null },
      include: { problemCategory: true },
    }),
    prisma.project.findMany({
      where: { deletedAt: null },
      include: { subdistrict: { include: { district: { include: { province: true } } } } },
    }),
  ]);

  const v2ActiveByUuid = new Map<string, (typeof v2WaterAll)[number]>();
  const v2DeletedByUuid = new Map<string, (typeof v2WaterAll)[number]>();
  for (const w of v2WaterAll) {
    if (!w.ec5Uuid) continue;
    if (w.deletedAt) v2DeletedByUuid.set(w.ec5Uuid, w);
    else v2ActiveByUuid.set(w.ec5Uuid, w);
  }

  const sbByUuid = new Map<string, any>();
  const sbNoUuid: any[] = [];
  for (const w of sbWater) {
    const u = String(w.ec5_uuid ?? "").trim();
    if (!u) sbNoUuid.push(w);
    else sbByUuid.set(u, w);
  }

  // 1. Water Sources Diff
  const inSbNotActiveInV2: Array<{ row: any; reason: string }> = [];
  for (const w of sbWater) {
    const u = String(w.ec5_uuid ?? "").trim();
    if (!u) {
      inSbNotActiveInV2.push({ row: w, reason: "NO_UUID_IN_SUPABASE" });
    } else if (!v2ActiveByUuid.has(u)) {
      inSbNotActiveInV2.push({
        row: w,
        reason: v2DeletedByUuid.has(u) ? "SOFT_DELETED_IN_V2" : "MISSING_IN_V2",
      });
    }
  }

  const inV2NotInSb: Array<(typeof v2WaterAll)[number]> = [];
  for (const [u, w] of v2ActiveByUuid.entries()) {
    if (!sbByUuid.has(u)) {
      inV2NotInSb.push(w);
    }
  }

  console.log("=== 1. WATER SOURCES DIFF ===");
  console.log(`Supabase water_sources: ${sbWater.length} (unique UUIDs: ${sbByUuid.size}, null UUID: ${sbNoUuid.length})`);
  console.log(`v2 active water_sources: ${v2ActiveByUuid.size} (soft-deleted: ${v2DeletedByUuid.size})`);
  console.log(`In Supabase but NOT active in v2: ${inSbNotActiveInV2.length}`);
  for (const item of inSbNotActiveInV2.slice(0, 40)) {
    const r = item.row;
    console.log(
      `  [${item.reason}] จ.${r.province} / อ.${r.district} / ต.${r.subdistrict} | ${r.water_name} (${r.water_type}) | uuid=${r.ec5_uuid} | src=${r.source_code}`,
    );
  }
  console.log(`In v2 active but NOT in Supabase: ${inV2NotInSb.length}`);
  for (const w of inV2NotInSb.slice(0, 40)) {
    console.log(
      `  [EXTRA_IN_V2] จ.${w.subdistrict.district.province.nameTh} / อ.${w.subdistrict.district.nameTh} / ต.${w.subdistrict.nameTh} | ${w.waterName} | uuid=${w.ec5Uuid}`,
    );
  }

  // 2. Water Storage Diff
  const sbStorageTotal = sbStorage.reduce((s, r) => s + Number(r.storage_volume ?? 0), 0);
  const v2StorageTotal = v2StorageAll.reduce((s, r) => s + Number(r.storageVolumeM3 ?? 0), 0);

  const sbStorageBySheet: Record<string, { cnt: number; vol: number }> = {};
  const sbStorageByTambon = new Map<string, number>();
  const sbStorageByType: Record<string, number> = {};
  for (const r of sbStorage) {
    const sh = String(r.source_sheet ?? "NULL");
    const v = Number(r.storage_volume ?? 0);
    if (!sbStorageBySheet[sh]) sbStorageBySheet[sh] = { cnt: 0, vol: 0 };
    sbStorageBySheet[sh].cnt++;
    sbStorageBySheet[sh].vol += v;

    const tk = `${r.province}|${r.district}|${r.subdistrict}`;
    sbStorageByTambon.set(tk, (sbStorageByTambon.get(tk) ?? 0) + v);

    const t = String(r.water_type ?? "NULL").trim();
    sbStorageByType[t] = (sbStorageByType[t] ?? 0) + v;
  }

  const v2StorageByTambon = new Map<string, number>();
  for (const r of v2StorageAll) {
    const tk = `${r.subdistrict.district.province.nameTh}|${r.subdistrict.district.nameTh}|${r.subdistrict.nameTh}`;
    v2StorageByTambon.set(tk, (v2StorageByTambon.get(tk) ?? 0) + Number(r.storageVolumeM3 ?? 0));
  }

  console.log("\n=== 2. WATER STORAGE DIFF ===");
  console.log(`Supabase storage rows: ${sbStorage.length}, total: ${sbStorageTotal.toLocaleString()} m3`);
  console.log(`v2 storage rows (CK003/004/005/007): ${v2StorageAll.length}, total: ${v2StorageTotal.toLocaleString()} m3`);
  console.log(`Delta (v2 - Supabase): ${(v2StorageTotal - sbStorageTotal).toLocaleString()} m3`);
  console.log("Supabase by source_sheet:", sbStorageBySheet);
  console.log("Supabase by water_type:", sbStorageByType);

  const allTambons = new Set([...sbStorageByTambon.keys(), ...v2StorageByTambon.keys()]);
  const tambonDiffs: Array<{ tambon: string; sb: number; v2: number; diff: number }> = [];
  for (const tk of allTambons) {
    const sb = sbStorageByTambon.get(tk) ?? 0;
    const v2 = v2StorageByTambon.get(tk) ?? 0;
    if (Math.abs(v2 - sb) > 1) {
      tambonDiffs.push({ tambon: tk, sb, v2, diff: v2 - sb });
    }
  }
  tambonDiffs.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  console.log(`Tambons with storage diff > 1 m3: ${tambonDiffs.length}`);
  for (const td of tambonDiffs.slice(0, 20)) {
    console.log(
      `  ${td.tambon}: Supabase=${td.sb.toLocaleString()} | v2=${td.v2.toLocaleString()} | diff=${td.diff.toLocaleString()}`,
    );
  }

  // 3. Water Problems Diff
  const sbProbCounts: Record<string, number> = {
    น้ำอุปโภคบริโภค: 0,
    น้ำเพื่อการผลิต: 0,
    น้ำท่วม: 0,
    น้ำเสีย: 0,
  };
  for (const p of sbProblems) {
    const k = String(p.problem ?? "").trim();
    if (k in sbProbCounts) sbProbCounts[k]++;
  }
  const v2ProbCounts: Record<string, number> = {
    น้ำอุปโภคบริโภค: 0,
    น้ำเพื่อการผลิต: 0,
    น้ำท่วม: 0,
    น้ำเสีย: 0,
  };
  for (const p of v2ProblemsAll) {
    const k = (p.problemCategory?.nameTh ?? p.problemCategoryRaw ?? "").trim();
    if (k in v2ProbCounts) v2ProbCounts[k]++;
  }
  console.log("\n=== 3. WATER PROBLEMS DIFF ===");
  console.log(`Supabase water_problems rows: ${sbProblems.length} ->`, sbProbCounts);
  console.log(`v2 water_problems rows: ${v2ProblemsAll.length} ->`, v2ProbCounts);

  // 4. Project Bank Diff
  const sbProjBudget = sbProjects.reduce((s, p) => s + Number(p.budget ?? 0), 0);
  const v2ProjBudget = v2ProjectsAll.reduce((s, p) => s + Number(p.budgetAmount ?? 0), 0);
  console.log("\n=== 4. PROJECT BANK DIFF ===");
  console.log(`Supabase project_bank: ${sbProjects.length} projects, budget=${sbProjBudget.toLocaleString()} THB`);
  console.log(`v2 projects: ${v2ProjectsAll.length} projects, budget=${v2ProjBudget.toLocaleString()} THB`);
}

main()
  .catch((err) => {
    console.error("❌ Diff failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
