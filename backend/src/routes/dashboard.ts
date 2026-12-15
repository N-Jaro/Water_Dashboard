import type { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { resolvePublicImageUrl } from "../lib/geoHelper.js";

const filterQuerySchema = z.object({
  province: z.string().trim().optional().default(""),
  district: z.string().trim().optional().default(""),
  subdistrict: z.string().trim().optional().default(""),
  type: z.string().trim().optional().default(""),
});

const paginatedWaterQuerySchema = filterQuerySchema.extend({
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(200).optional().default(10),
});

function buildSubdistrictWhere(province: string, district: string, subdistrict: string): Prisma.SubdistrictWhereInput {
  const where: Prisma.SubdistrictWhereInput = {};
  if (subdistrict) where.nameTh = subdistrict;
  if (district || province) {
    where.district = {
      ...(district ? { nameTh: district } : {}),
      ...(province ? { province: { nameTh: province } } : {}),
    };
  }
  return where;
}

export async function dashboardRoutes(app: FastifyInstance) {
  // -------------------------------------------------------
  // GET /api/v1/filters — Cascading location & type options
  // -------------------------------------------------------
  app.get("/api/v1/filters", async (req) => {
    const query = filterQuerySchema.parse(req.query);

    // Only list provinces/districts/subdistricts that actually have water sources or projects
    const [provinces, districts, subdistricts, waterTypes, projectYears, strategies] =
      await Promise.all([
        prisma.province.findMany({
          where: {
            districts: {
              some: {
                subdistricts: {
                  some: {
                    OR: [
                      { waterSources: { some: { deletedAt: null } } },
                      { projects: { some: { deletedAt: null } } },
                    ],
                  },
                },
              },
            },
          },
          select: { nameTh: true },
          orderBy: { nameTh: "asc" },
        }),
        prisma.district.findMany({
          where: {
            ...(query.province ? { province: { nameTh: query.province } } : {}),
            subdistricts: {
              some: {
                OR: [
                  { waterSources: { some: { deletedAt: null } } },
                  { projects: { some: { deletedAt: null } } },
                ],
              },
            },
          },
          select: { nameTh: true },
          orderBy: { nameTh: "asc" },
        }),
        prisma.subdistrict.findMany({
          where: {
            ...(query.district ? { district: { nameTh: query.district } } : {}),
            ...(query.province ? { district: { province: { nameTh: query.province } } } : {}),
            OR: [
              { waterSources: { some: { deletedAt: null } } },
              { projects: { some: { deletedAt: null } } },
            ],
          },
          select: { nameTh: true },
          orderBy: { nameTh: "asc" },
        }),
        prisma.waterType.findMany({
          where: { sortOrder: { lte: 20 } },
          select: { nameTh: true, sortOrder: true },
          orderBy: [{ sortOrder: "asc" }, { nameTh: "asc" }],
        }),
        prisma.project.findMany({
          where: { deletedAt: null, budgetYear: { not: null } },
          distinct: ["budgetYear"],
          select: { budgetYear: true },
          orderBy: { budgetYear: "desc" },
        }),
        prisma.strategy.findMany({
          where: { strategyNo: { not: null } },
          select: { strategyNo: true, nameTh: true },
          orderBy: [{ strategyNo: "asc" }, { nameTh: "asc" }],
        }),
      ]);

    const uniqueSorted = (arr: string[]) =>
      Array.from(new Set(arr)).sort((a, b) => a.localeCompare(b, "th"));

    return {
      provinces: uniqueSorted(provinces.map((p) => p.nameTh)),
      districts: uniqueSorted(districts.map((d) => d.nameTh)),
      subdistricts: uniqueSorted(subdistricts.map((s) => s.nameTh)),
      types: waterTypes.map((t) => t.nameTh),
      years: projectYears.map((y) => String(y.budgetYear)).filter(Boolean),
      strategies: strategies.map((s) => s.nameTh),
    };
  });

  // -------------------------------------------------------
  // GET /api/v1/dashboard/summary — Server-computed KPIs & Charts
  // -------------------------------------------------------
  app.get("/api/v1/dashboard/summary", async (req) => {
    const { province, district, subdistrict, type } = filterQuerySchema.parse(req.query);
    const subdistrictWhere = buildSubdistrictWhere(province, district, subdistrict);

    const waterSourceWhere: Prisma.WaterSourceWhereInput = {
      deletedAt: null,
      subdistrict: subdistrictWhere,
      ...(type
        ? {
            OR: [
              { waterType: { nameTh: type } },
              { waterTypeRaw: { contains: type } },
            ],
          }
        : {}),
    };

    // Storage uses CK003 / CK004 / CK005 / CK007 (excludes CK006 groundwater wells, matching v1)
    const storageWhere: Prisma.WaterStorageEntryWhereInput = {
      deletedAt: null,
      subdistrict: subdistrictWhere,
      OR: [
        { sourceSheet: null },
        { sourceSheet: { in: ["CK003", "CK004", "CK005", "CK007"] } },
      ],
      ...(type
        ? {
            AND: [
              {
                OR: [
                  { waterType: { nameTh: type } },
                  { waterTypeRaw: { contains: type } },
                ],
              },
            ],
          }
        : {}),
    };

    const problemWhere: Prisma.WaterProblemWhereInput = {
      deletedAt: null,
      subdistrict: subdistrictWhere,
    };

    const [
      totalWaterSource,
      waterTypeGroups,
      usageGroups,
      storageGroups,
      problemGroups,
      allWaterTypes,
      allProblemCategories,
    ] = await Promise.all([
      prisma.waterSource.count({ where: waterSourceWhere }),
      prisma.waterSource.groupBy({
        by: ["waterTypeId", "waterTypeRaw"],
        where: waterSourceWhere,
        _count: { _all: true },
      }),
      prisma.waterSource.groupBy({
        by: ["usage"],
        where: { ...waterSourceWhere, usage: { not: null } },
        _count: { _all: true },
      }),
      prisma.waterStorageEntry.groupBy({
        by: ["waterTypeId", "waterTypeRaw"],
        where: storageWhere,
        _sum: { storageVolumeM3: true },
      }),
      prisma.waterProblem.groupBy({
        by: ["problemCategoryId", "problemCategoryRaw"],
        where: problemWhere,
        _count: { _all: true },
      }),
      prisma.waterType.findMany({
        where: { sortOrder: { lte: 20 } },
        select: { id: true, nameTh: true },
        orderBy: [{ sortOrder: "asc" }, { nameTh: "asc" }],
      }),
      prisma.problemCategory.findMany({
        where: { sortOrder: { lte: 20 } },
        select: { id: true, nameTh: true },
      }),
    ]);

    const waterTypeNameById = new Map(allWaterTypes.map((wt) => [wt.id, wt.nameTh]));
    const standardWaterTypeSet = new Set(allWaterTypes.map((wt) => wt.nameTh));
    const problemCatNameById = new Map(allProblemCategories.map((pc) => [pc.id, pc.nameTh]));

    // Count by type — strictly the 10 standard WATER_TYPES (matching v1 KPISection)
    const countByType: Record<string, number> = {};
    for (const wt of allWaterTypes) {
      countByType[wt.nameTh] = 0;
    }

    for (const grp of waterTypeGroups) {
      const cnt = grp._count._all;
      const mapped = grp.waterTypeId != null ? waterTypeNameById.get(grp.waterTypeId) : undefined;
      const raw = grp.waterTypeRaw || "";

      if (raw.includes(",")) {
        const parts = raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        let matchedAny = false;
        for (const p of parts) {
          if (standardWaterTypeSet.has(p)) {
            countByType[p] += cnt;
            matchedAny = true;
          }
        }
        if (!matchedAny && mapped && standardWaterTypeSet.has(mapped)) {
          countByType[mapped] += cnt;
        }
      } else if (mapped && standardWaterTypeSet.has(mapped)) {
        countByType[mapped] += cnt;
      } else if (standardWaterTypeSet.has(raw.trim())) {
        countByType[raw.trim()] += cnt;
      }
    }

    const utilization: Record<string, number> = {};
    for (const grp of usageGroups) {
      const usage = grp.usage?.trim();
      if (usage) {
        utilization[usage] = (utilization[usage] || 0) + grp._count._all;
      }
    }

    // Storage summary from PostgreSQL GROUP BY + SUM (clean standard water types, ordered consistently)
    let totalStorage = 0;
    const rawStorageByType: Record<string, number> = {};
    for (const grp of storageGroups) {
      const vol = Number(grp._sum.storageVolumeM3 || 0);
      totalStorage += vol;
      const mapped = grp.waterTypeId != null ? waterTypeNameById.get(grp.waterTypeId) : undefined;
      const typeName = mapped || (standardWaterTypeSet.has((grp.waterTypeRaw || "").trim()) ? (grp.waterTypeRaw || "").trim() : "");
      if (typeName && vol > 0) {
        rawStorageByType[typeName] = (rawStorageByType[typeName] || 0) + vol;
      }
    }

    // Order storageByType descending by volume for clean readable horizontal bars
    const storageByType: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawStorageByType).sort((a, b) => b[1] - a[1])) {
      storageByType[k] = v;
    }

    // Problem summary — strictly the 4 standard categories (matching v1 App.tsx)
    const problemSummary: Record<string, number> = {
      น้ำอุปโภคบริโภค: 0,
      น้ำเพื่อการผลิต: 0,
      น้ำท่วม: 0,
      น้ำเสีย: 0,
    };
    for (const grp of problemGroups) {
      const cat = (
        (grp.problemCategoryId != null ? problemCatNameById.get(grp.problemCategoryId) : null) ||
        grp.problemCategoryRaw ||
        ""
      ).trim();
      if (cat in problemSummary) {
        problemSummary[cat] += grp._count._all;
      }
    }

    return {
      totalWaterSource,
      totalStorage,
      storageByType,
      countByType,
      utilization,
      problemSummary,
    };
  });

  // -------------------------------------------------------
  // GET /api/v1/water-sources — Server-side paginated table data
  // -------------------------------------------------------
  app.get("/api/v1/water-sources", async (req) => {
    const { province, district, subdistrict, type, page, pageSize } =
      paginatedWaterQuerySchema.parse(req.query);

    const where: Prisma.WaterSourceWhereInput = {
      deletedAt: null,
      subdistrict: buildSubdistrictWhere(province, district, subdistrict),
      ...(type
        ? {
            OR: [
              { waterType: { nameTh: type } },
              { waterTypeRaw: { contains: type } },
            ],
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      prisma.waterSource.count({ where }),
      prisma.waterSource.findMany({
        where,
        include: {
          waterType: { select: { nameTh: true } },
          village: { select: { mooNo: true, nameTh: true } },
          subdistrict: {
            select: {
              nameTh: true,
              district: {
                select: {
                  nameTh: true,
                  province: { select: { nameTh: true } },
                },
              },
            },
          },
        },
        orderBy: [{ id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      total,
      page,
      pageSize,
      items: rows.map((row) => ({
        id: row.id,
        ec5_uuid: row.ec5Uuid ?? `ws-${row.id}`,
        province: row.subdistrict.district.province.nameTh,
        district: row.subdistrict.district.nameTh,
        subdistrict: row.subdistrict.nameTh,
        moo: row.village?.mooNo ?? row.mooNo ?? null,
        village: row.village?.nameTh ?? row.villageNameRaw ?? "",
        name: row.waterName,
        type: row.waterType?.nameTh ?? row.waterTypeRaw ?? "",
        subType: row.subType ?? "",
        width: row.widthM ?? 0,
        length: row.lengthM ?? 0,
        depth: row.depthM ?? 0,
        volume: row.volumeM3 ?? 0,
        usage: row.usage ?? "",
        usageDesc: row.usageDesc ?? "",
        problem: row.problemText ?? "",
        lat: row.lat,
        lng: row.lng,
        image: resolvePublicImageUrl(row.localImagePath, row.originalImageUrl),
      })),
    };
  });

  // -------------------------------------------------------
  // GET /api/v1/water-sources/geojson — Map markers & photo carousel list
  // -------------------------------------------------------
  app.get("/api/v1/water-sources/geojson", async (req) => {
    const { province, district, subdistrict, type } = filterQuerySchema.parse(req.query);

    const where: Prisma.WaterSourceWhereInput = {
      deletedAt: null,
      subdistrict: buildSubdistrictWhere(province, district, subdistrict),
      ...(type
        ? {
            OR: [
              { waterType: { nameTh: type } },
              { waterTypeRaw: { contains: type } },
            ],
          }
        : {}),
    };

    const rows = await prisma.waterSource.findMany({
      where,
      include: {
        waterType: { select: { nameTh: true } },
        village: { select: { mooNo: true, nameTh: true } },
        subdistrict: {
          select: {
            nameTh: true,
            district: {
              select: {
                nameTh: true,
                province: { select: { nameTh: true } },
              },
            },
          },
        },
      },
      orderBy: [{ id: "asc" }],
    });

    const features = rows
      .filter((r) => r.lat != null && r.lng != null)
      .map((r) => ({
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [r.lng as number, r.lat as number],
        },
        properties: {
          id: r.id,
          ec5_uuid: r.ec5Uuid ?? `ws-${r.id}`,
          province: r.subdistrict.district.province.nameTh,
          district: r.subdistrict.district.nameTh,
          subdistrict: r.subdistrict.nameTh,
          moo: r.village?.mooNo ?? r.mooNo ?? null,
          village: r.village?.nameTh ?? r.villageNameRaw ?? "",
          name: r.waterName,
          type: r.waterType?.nameTh ?? r.waterTypeRaw ?? "",
          width: r.widthM ?? 0,
          length: r.lengthM ?? 0,
          depth: r.depthM ?? 0,
          volume: r.volumeM3 ?? 0,
          usage: r.usage ?? "",
          usageDesc: r.usageDesc ?? "",
          problem: r.problemText ?? "",
          lat: r.lat,
          lng: r.lng,
          image: resolvePublicImageUrl(r.localImagePath, r.originalImageUrl),
        },
      }));

    return {
      type: "FeatureCollection",
      total: rows.length,
      features,
    };
  });

  // -------------------------------------------------------
  // GET /api/v1/boundaries/geojson — Dynamic PostGIS Tambon boundaries
  // -------------------------------------------------------
  app.get("/api/v1/boundaries/geojson", async (req) => {
    const { province, district, subdistrict } = filterQuerySchema.parse(req.query);

    const conditions: Prisma.Sql[] = [Prisma.sql`s.boundary_geom IS NOT NULL`];
    if (province) {
      conditions.push(Prisma.sql`p.name_th = ${province}`);
    }
    if (district) {
      conditions.push(Prisma.sql`d.name_th = ${district}`);
    }
    if (subdistrict) {
      conditions.push(Prisma.sql`s.name_th = ${subdistrict}`);
    }

    const whereSql = Prisma.join(conditions, " AND ");

    const rows = await prisma.$queryRaw<
      Array<{
        id: number;
        pcode: string | null;
        subdistrict: string;
        district: string;
        province: string;
        geojson: string;
      }>
    >`
      SELECT
        s.id,
        s.pcode,
        s.name_th AS subdistrict,
        d.name_th AS district,
        p.name_th AS province,
        ST_AsGeoJSON(s.boundary_geom) AS geojson
      FROM subdistricts s
      JOIN districts d ON d.id = s.district_id
      JOIN provinces p ON p.id = d.province_id
      WHERE ${whereSql}
    `;

    return {
      type: "FeatureCollection",
      features: rows.map((r) => ({
        type: "Feature",
        properties: {
          id: r.id,
          pcode: r.pcode,
          subdistrict: r.subdistrict,
          district: r.district,
          province: r.province,
        },
        geometry: JSON.parse(r.geojson),
      })),
    };
  });
}
