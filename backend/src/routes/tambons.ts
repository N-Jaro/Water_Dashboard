import type { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { resolvePublicImageUrl } from "../lib/geoHelper.js";

const tambonListSchema = z.object({
  province: z.string().trim().optional().default(""),
  district: z.string().trim().optional().default(""),
  search: z.string().trim().optional().default(""),
});

export async function tambonRoutes(app: FastifyInstance) {
  // -------------------------------------------------------
  // GET /api/v1/tambons — All subdistricts with KPIs for Directory & Ranking
  // -------------------------------------------------------
  app.get("/api/v1/tambons", async (req) => {
    const { province, district, search } = tambonListSchema.parse(req.query);

    const conditions: Prisma.Sql[] = [
      Prisma.sql`(ws.cnt > 0 OR pr.cnt > 0 OR wp.cnt > 0 OR s.boundary_geom IS NOT NULL)`,
    ];
    if (province) conditions.push(Prisma.sql`p.name_th = ${province}`);
    if (district) conditions.push(Prisma.sql`d.name_th = ${district}`);
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        Prisma.sql`(s.name_th ILIKE ${pattern} OR d.name_th ILIKE ${pattern} OR p.name_th ILIKE ${pattern})`,
      );
    }

    const whereSql = Prisma.join(conditions, " AND ");

    const rows = await prisma.$queryRaw<
      Array<{
        id: number;
        name_th: string;
        district: string;
        province: string;
        area_sqkm: number | null;
        has_boundary: boolean;
        source_count: bigint;
        total_storage: number;
        problem_count: bigint;
        affected_households: bigint;
        project_count: bigint;
        total_budget: number;
        total_population: bigint;
        total_households: bigint;
        total_agri_rai: number;
      }>
    >`
      SELECT
        s.id,
        s.name_th,
        d.name_th AS district,
        p.name_th AS province,
        s.area_sqkm,
        (s.boundary_geom IS NOT NULL) AS has_boundary,
        COALESCE(ws.cnt, 0) AS source_count,
        COALESCE(st.vol, 0)::float8 AS total_storage,
        COALESCE(wp.cnt, 0) AS problem_count,
        COALESCE(wp.hh, 0) AS affected_households,
        COALESCE(pr.cnt, 0) AS project_count,
        COALESCE(pr.budget, 0)::float8 AS total_budget,
        COALESCE(dm.pop, 0) AS total_population,
        COALESCE(dm.hh, 0) AS total_households,
        COALESCE(ag.rai, 0)::float8 AS total_agri_rai
      FROM subdistricts s
      JOIN districts d ON d.id = s.district_id
      JOIN provinces p ON p.id = d.province_id
      LEFT JOIN (
        SELECT subdistrict_id, COUNT(*) AS cnt
        FROM water_sources
        WHERE deleted_at IS NULL
        GROUP BY subdistrict_id
      ) ws ON ws.subdistrict_id = s.id
      LEFT JOIN (
        SELECT subdistrict_id, SUM(storage_volume_m3) AS vol
        FROM water_storage_entries
        WHERE deleted_at IS NULL AND (source_sheet IS NULL OR source_sheet IN ('CK003','CK004','CK005','CK007'))
        GROUP BY subdistrict_id
      ) st ON st.subdistrict_id = s.id
      LEFT JOIN (
        SELECT subdistrict_id, COUNT(*) AS cnt, COALESCE(SUM(affected_households), 0) AS hh
        FROM water_problems
        WHERE deleted_at IS NULL
        GROUP BY subdistrict_id
      ) wp ON wp.subdistrict_id = s.id
      LEFT JOIN (
        SELECT subdistrict_id, COUNT(*) AS cnt, COALESCE(SUM(budget_amount), 0) AS budget
        FROM projects
        WHERE deleted_at IS NULL
        GROUP BY subdistrict_id
      ) pr ON pr.subdistrict_id = s.id
      LEFT JOIN (
        SELECT subdistrict_id, COALESCE(SUM(total_count), 0) AS pop, COALESCE(SUM(households), 0) AS hh
        FROM tambon_demographics
        GROUP BY subdistrict_id
      ) dm ON dm.subdistrict_id = s.id
      LEFT JOIN (
        SELECT subdistrict_id, COALESCE(SUM(COALESCE(rice_rai,0) + COALESCE(cassava_rai,0) + COALESCE(rubber_rai,0)), 0) AS rai
        FROM tambon_agriculture
        GROUP BY subdistrict_id
      ) ag ON ag.subdistrict_id = s.id
      WHERE ${whereSql}
      ORDER BY p.name_th ASC, d.name_th ASC, s.name_th ASC
    `;

    return {
      total: rows.length,
      items: rows.map((r) => ({
        id: r.id,
        subdistrict: r.name_th,
        district: r.district,
        province: r.province,
        areaSqkm: r.area_sqkm ?? 0,
        hasBoundary: r.has_boundary,
        sourceCount: Number(r.source_count),
        totalStorage: Number(r.total_storage),
        problemCount: Number(r.problem_count),
        affectedHouseholds: Number(r.affected_households),
        projectCount: Number(r.project_count),
        totalBudget: Number(r.total_budget),
        totalPopulation: Number(r.total_population),
        totalHouseholds: Number(r.total_households),
        totalAgriRai: Number(r.total_agri_rai),
      })),
    };
  });

  // -------------------------------------------------------
  // GET /api/v1/tambons/:id — Complete 1-Page Tambon Fact Sheet Dossier
  // -------------------------------------------------------
  app.get("/api/v1/tambons/:id", async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.status(400).send({ error: "Invalid subdistrict id" });
    }

    const sub = await prisma.subdistrict.findUnique({
      where: { id },
      include: {
        district: {
          include: { province: true },
        },
      },
    });

    if (!sub) {
      return reply.status(404).send({ error: "Subdistrict not found" });
    }

    const [
      boundaryRows,
      waterSources,
      storageEntries,
      waterProblems,
      projects,
      villages,
      demographics,
      agriculture,
      livestock,
      facilities,
      allWaterTypes,
    ] = await Promise.all([
      prisma.$queryRaw<Array<{ geojson: string | null }>>`
        SELECT ST_AsGeoJSON(boundary_geom) AS geojson
        FROM subdistricts
        WHERE id = ${id}
      `,
      prisma.waterSource.findMany({
        where: { subdistrictId: id, deletedAt: null },
        include: {
          waterType: { select: { nameTh: true } },
          village: { select: { mooNo: true, nameTh: true } },
        },
        orderBy: [{ mooNo: "asc" }, { volumeM3: "desc" }],
      }),
      prisma.waterStorageEntry.findMany({
        where: {
          subdistrictId: id,
          deletedAt: null,
          OR: [
            { sourceSheet: null },
            { sourceSheet: { in: ["CK003", "CK004", "CK005", "CK007"] } },
          ],
        },
        include: { waterType: { select: { nameTh: true } } },
      }),
      prisma.waterProblem.findMany({
        where: { subdistrictId: id, deletedAt: null },
        include: {
          problemCategory: { select: { nameTh: true } },
          village: { select: { mooNo: true, nameTh: true } },
        },
        orderBy: [{ mooNo: "asc" }, { id: "asc" }],
      }),
      prisma.project.findMany({
        where: { subdistrictId: id, deletedAt: null },
        include: {
          strategy: { select: { nameTh: true } },
          village: { select: { mooNo: true, nameTh: true } },
        },
        orderBy: [{ budgetYear: "desc" }, { budgetAmount: "desc" }],
      }),
      prisma.village.findMany({
        where: { subdistrictId: id },
        orderBy: { mooNo: "asc" },
      }),
      prisma.tambonDemographic.findMany({
        where: { subdistrictId: id },
        orderBy: { mooNo: "asc" },
      }),
      prisma.tambonAgriculture.findMany({
        where: { subdistrictId: id },
        orderBy: { mooNo: "asc" },
      }),
      prisma.tambonLivestock.findMany({
        where: { subdistrictId: id },
        orderBy: { mooNo: "asc" },
      }),
      prisma.tambonFacility.findMany({
        where: { subdistrictId: id },
        orderBy: { id: "asc" },
      }),
      prisma.waterType.findMany({
        where: { sortOrder: { lte: 20 } },
        select: { nameTh: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    const standardTypes = new Set(allWaterTypes.map((t) => t.nameTh));
    const countByType: Record<string, number> = {};
    const storageByType: Record<string, number> = {};
    let totalStorage = 0;

    for (const st of storageEntries) {
      const vol = Number(st.storageVolumeM3 || 0);
      totalStorage += vol;
      const typeName = st.waterType?.nameTh || (standardTypes.has((st.waterTypeRaw || "").trim()) ? (st.waterTypeRaw || "").trim() : "");
      if (typeName && vol > 0) {
        storageByType[typeName] = (storageByType[typeName] || 0) + vol;
      }
    }

    for (const ws of waterSources) {
      const typeName = ws.waterType?.nameTh || ws.waterTypeRaw || "อื่นๆ";
      if (standardTypes.has(typeName)) {
        countByType[typeName] = (countByType[typeName] || 0) + 1;
      }
    }

    const problemSummary: Record<string, number> = {
      น้ำอุปโภคบริโภค: 0,
      น้ำเพื่อการผลิต: 0,
      น้ำท่วม: 0,
      น้ำเสีย: 0,
    };
    let totalAffectedHouseholds = 0;
    let totalAffectedRai = 0;
    for (const wp of waterProblems) {
      const cat = (wp.problemCategory?.nameTh ?? wp.problemCategoryRaw ?? "").trim();
      if (cat in problemSummary) problemSummary[cat]++;
      totalAffectedHouseholds += wp.affectedHouseholds ?? 0;
      totalAffectedRai += wp.affectedAreaRai ?? 0;
    }

    const byStrategy: Record<string, { count: number; budget: number }> = {};
    let totalBudget = 0;
    for (const pr of projects) {
      const amt = Number(pr.budgetAmount ?? 0);
      totalBudget += amt;
      const st = (pr.strategy?.nameTh ?? pr.strategyRaw ?? "ไม่ระบุยุทธศาสตร์").trim();
      const cur = byStrategy[st] ?? { count: 0, budget: 0 };
      cur.count += 1;
      cur.budget += amt;
      byStrategy[st] = cur;
    }

    // Build unified village-level matrix (หมู่ที่ 1..N)
    const mooSet = new Set<number>();
    villages.forEach((v) => mooSet.add(v.mooNo));
    demographics.forEach((d) => mooSet.add(d.mooNo));
    agriculture.forEach((a) => mooSet.add(a.mooNo));
    waterSources.forEach((w) => {
      const m = w.village?.mooNo ?? w.mooNo;
      if (m != null) mooSet.add(m);
    });
    waterProblems.forEach((p) => {
      const m = p.village?.mooNo ?? p.mooNo;
      if (m != null) mooSet.add(m);
    });

    const villageMap = new Map(villages.map((v) => [v.mooNo, v]));
    const demoMap = new Map(demographics.map((d) => [d.mooNo, d]));
    const agriMap = new Map(agriculture.map((a) => [a.mooNo, a]));
    const liveMap = new Map(livestock.map((l) => [l.mooNo, l]));

    const villageRows = Array.from(mooSet)
      .sort((a, b) => a - b)
      .map((mooNo) => {
        const v = villageMap.get(mooNo);
        const d = demoMap.get(mooNo);
        const a = agriMap.get(mooNo);
        const l = liveMap.get(mooNo);
        const wsInMoo = waterSources.filter((w) => (w.village?.mooNo ?? w.mooNo) === mooNo);
        const wpInMoo = waterProblems.filter((p) => (p.village?.mooNo ?? p.mooNo) === mooNo);
        const prInMoo = projects.filter(
          (p) => p.village?.mooNo === mooNo || p.villageNo === String(mooNo),
        );

        return {
          mooNo,
          villageName: v?.nameTh || d?.villageName || a?.villageName || wsInMoo[0]?.villageNameRaw || `หมู่ที่ ${mooNo}`,
          watershed: v?.mainWatershedName || "",
          households: d?.households ?? 0,
          population: d?.totalCount ?? 0,
          riceRai: a?.riceRai ?? 0,
          cassavaRai: a?.cassavaRai ?? 0,
          rubberRai: a?.rubberRai ?? 0,
          livestockTotal:
            (l?.cattle ?? 0) + (l?.buffalo ?? 0) + (l?.pig ?? 0) + (l?.goat ?? 0) + (l?.chicken ?? 0) + (l?.duck ?? 0),
          waterSourceCount: wsInMoo.length,
          waterVolumeM3: wsInMoo.reduce((acc, w) => acc + (w.volumeM3 ?? 0), 0),
          problemCount: wpInMoo.length,
          projectCount: prInMoo.length,
          projectBudget: prInMoo.reduce((acc, p) => acc + Number(p.budgetAmount ?? 0), 0),
        };
      });

    const boundaryJson = boundaryRows[0]?.geojson ? JSON.parse(boundaryRows[0].geojson) : null;

    return {
      tambon: {
        id: sub.id,
        pcode: sub.pcode,
        subdistrict: sub.nameTh,
        district: sub.district.nameTh,
        province: sub.district.province.nameTh,
        areaSqkm: sub.areaSqkm ?? 0,
      },
      boundary: boundaryJson
        ? {
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                properties: {
                  id: sub.id,
                  subdistrict: sub.nameTh,
                  district: sub.district.nameTh,
                  province: sub.district.province.nameTh,
                },
                geometry: boundaryJson,
              },
            ],
          }
        : null,
      summary: {
        sourceCount: waterSources.length,
        totalStorage,
        problemCount: waterProblems.length,
        totalAffectedHouseholds,
        totalAffectedRai,
        projectCount: projects.length,
        totalBudget,
        villageCount: villageRows.length,
        totalHouseholds: demographics.reduce((a, b) => a + (b.households ?? 0), 0),
        totalPopulation: demographics.reduce((a, b) => a + (b.totalCount ?? 0), 0),
        totalRiceRai: agriculture.reduce((a, b) => a + (b.riceRai ?? 0), 0),
        totalCassavaRai: agriculture.reduce((a, b) => a + (b.cassavaRai ?? 0), 0),
        totalRubberRai: agriculture.reduce((a, b) => a + (b.rubberRai ?? 0), 0),
        facilityCount: facilities.length,
      },
      countByType,
      storageByType,
      problemSummary,
      byStrategy,
      villages: villageRows,
      waterSources: waterSources.map((w) => ({
        id: w.id,
        name: w.waterName,
        type: w.waterType?.nameTh ?? w.waterTypeRaw ?? "",
        moo: w.village?.mooNo ?? w.mooNo ?? null,
        village: w.village?.nameTh ?? w.villageNameRaw ?? "",
        width: w.widthM ?? 0,
        length: w.lengthM ?? 0,
        depth: w.depthM ?? 0,
        volume: w.volumeM3 ?? 0,
        usage: w.usage ?? "",
        problem: w.problemText ?? "",
        lat: w.lat,
        lng: w.lng,
        image: resolvePublicImageUrl(w.localImagePath, w.originalImageUrl, w.imageSyncStatus),
      })),
      waterProblems: waterProblems.map((p) => ({
        id: p.id,
        category: p.problemCategory?.nameTh ?? p.problemCategoryRaw,
        desc: p.problemAreaDesc ?? "",
        moo: p.village?.mooNo ?? p.mooNo ?? null,
        village: p.village?.nameTh ?? p.villageNameRaw ?? "",
        affectedHouseholds: p.affectedHouseholds ?? 0,
        affectedAreaRai: p.affectedAreaRai ?? 0,
        occurrencePeriod: p.occurrencePeriod ?? "",
        lat: p.lat,
        lng: p.lng,
      })),
      projects: projects.map((p) => ({
        id: p.id,
        no: p.seqNo ?? String(p.id),
        projectName: p.projectName,
        projectDetail: p.projectDetail ?? "",
        strategy: p.strategy?.nameTh ?? p.strategyRaw ?? "",
        year: p.budgetYear ?? 0,
        budget: Number(p.budgetAmount ?? 0),
        benefit: p.expectedBenefit ?? "",
        responsibleAgency: p.responsibleAgency ?? "",
        supportingAgency: p.supportingAgency ?? "",
        villageNo: p.villageNo ?? (p.village?.mooNo != null ? String(p.village.mooNo) : ""),
        villageName: p.village?.nameTh ?? p.villageNameRaw ?? "",
        lat: p.lat,
        long: p.lng,
      })),
      facilities: facilities.map((f) => ({
        id: f.id,
        name: f.name,
        facilityType: f.facilityType ?? "",
        staffCount: f.staffCount ?? 0,
        mooNo: f.mooNo,
        villageName: f.villageName ?? "",
      })),
    };
  });
}
