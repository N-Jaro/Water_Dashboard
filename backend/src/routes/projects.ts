import type { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";

const projectFilterSchema = z.object({
  province: z.string().trim().optional().default(""),
  district: z.string().trim().optional().default(""),
  subdistrict: z.string().trim().optional().default(""),
  year: z.string().trim().optional().default(""),
  strategy: z.string().trim().optional().default(""),
  search: z.string().trim().optional().default(""),
});

const projectListSchema = projectFilterSchema.extend({
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(200).optional().default(10),
});

function buildProjectWhere(q: z.infer<typeof projectFilterSchema>): Prisma.ProjectWhereInput {
  const subdistrictWhere: Prisma.SubdistrictWhereInput = {};
  if (q.subdistrict) subdistrictWhere.nameTh = q.subdistrict;
  if (q.district || q.province) {
    subdistrictWhere.district = {
      ...(q.district ? { nameTh: q.district } : {}),
      ...(q.province ? { province: { nameTh: q.province } } : {}),
    };
  }

  const parsedYear = q.year ? Number(q.year) : NaN;

  return {
    deletedAt: null,
    subdistrict: subdistrictWhere,
    ...(Number.isFinite(parsedYear) ? { budgetYear: parsedYear } : {}),
    ...(q.strategy
      ? {
          OR: [
            { strategy: { nameTh: q.strategy } },
            { strategyRaw: q.strategy },
          ],
        }
      : {}),
    ...(q.search
      ? {
          OR: [
            { projectName: { contains: q.search, mode: "insensitive" } },
            { villageNo: { contains: q.search, mode: "insensitive" } },
            { villageNameRaw: { contains: q.search, mode: "insensitive" } },
            { responsibleAgency: { contains: q.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

export async function projectRoutes(app: FastifyInstance) {
  // -------------------------------------------------------
  // GET /api/v1/projects — Filtered & paginated Project Bank
  // -------------------------------------------------------
  app.get("/api/v1/projects", async (req) => {
    const query = projectListSchema.parse(req.query);
    const where = buildProjectWhere(query);

    const [total, rows] = await Promise.all([
      prisma.project.count({ where }),
      prisma.project.findMany({
        where,
        include: {
          strategy: { select: { nameTh: true } },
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
        orderBy: [{ budgetYear: "desc" }, { id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    return {
      total,
      page: query.page,
      pageSize: query.pageSize,
      items: rows.map((p) => ({
        id: p.id,
        province: p.subdistrict.district.province.nameTh,
        district: p.subdistrict.district.nameTh,
        subdistrict: p.subdistrict.nameTh,
        no: p.seqNo ?? String(p.id),
        projectName: p.projectName,
        projectDetail: p.projectDetail ?? "",
        responsibleAgency: p.responsibleAgency ?? "",
        supportingAgency: p.supportingAgency ?? "",
        budget: Number(p.budgetAmount ?? 0),
        year: p.budgetYear ?? 0,
        strategy: p.strategy?.nameTh ?? p.strategyRaw ?? "",
        benefit: p.expectedBenefit ?? "",
        villageNo: p.villageNo ?? (p.village?.mooNo != null ? String(p.village.mooNo) : ""),
        villageName: p.village?.nameTh ?? p.villageNameRaw ?? "",
        waterSource: p.waterSourceName ?? "",
        lat: p.lat,
        long: p.lng,
      })),
    };
  });

  // -------------------------------------------------------
  // GET /api/v1/projects/summary — KPIs & 5-Strategy Chart
  // -------------------------------------------------------
  app.get("/api/v1/projects/summary", async (req) => {
    const query = projectFilterSchema.parse(req.query);
    const where = buildProjectWhere(query);

    const [rows, distinctYears, distinctStrategies] = await Promise.all([
      prisma.project.findMany({
        where,
        select: {
          budgetAmount: true,
          strategyRaw: true,
          strategy: { select: { nameTh: true } },
        },
      }),
      prisma.project.findMany({
        where: { deletedAt: null, budgetYear: { not: null } },
        distinct: ["budgetYear"],
        select: { budgetYear: true },
        orderBy: { budgetYear: "desc" },
      }),
      prisma.project.findMany({
        where: { deletedAt: null },
        select: {
          strategyRaw: true,
          strategy: { select: { nameTh: true } },
        },
      }),
    ]);

    const projectCount = rows.length;
    let totalBudget = 0;
    const byStrategy: Record<string, number> = {};

    for (const r of rows) {
      totalBudget += Number(r.budgetAmount ?? 0);
      const stName = (r.strategy?.nameTh ?? r.strategyRaw ?? "").trim();
      if (stName) {
        byStrategy[stName] = (byStrategy[stName] || 0) + 1;
      }
    }

    const availableStrategies = Array.from(
      new Set(
        distinctStrategies
          .map((s) => (s.strategy?.nameTh ?? s.strategyRaw ?? "").trim())
          .filter(Boolean),
      ),
    );

    return {
      projectCount,
      totalBudget,
      byStrategy,
      years: distinctYears.map((y) => String(y.budgetYear)).filter(Boolean),
      strategies: availableStrategies,
    };
  });

  // -------------------------------------------------------
  // GET /api/v1/projects/geojson — Project Map pins
  // -------------------------------------------------------
  app.get("/api/v1/projects/geojson", async (req) => {
    const query = projectFilterSchema.parse(req.query);
    const where = buildProjectWhere(query);

    const rows = await prisma.project.findMany({
      where: {
        ...where,
        lat: { not: null },
        lng: { not: null },
      },
      include: {
        strategy: { select: { nameTh: true } },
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
    });

    return {
      type: "FeatureCollection",
      features: rows.map((p) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [p.lng as number, p.lat as number],
        },
        properties: {
          id: p.id,
          province: p.subdistrict.district.province.nameTh,
          district: p.subdistrict.district.nameTh,
          subdistrict: p.subdistrict.nameTh,
          no: p.seqNo ?? String(p.id),
          projectName: p.projectName,
          projectDetail: p.projectDetail ?? "",
          responsibleAgency: p.responsibleAgency ?? "",
          supportingAgency: p.supportingAgency ?? "",
          budget: Number(p.budgetAmount ?? 0),
          year: p.budgetYear ?? 0,
          strategy: p.strategy?.nameTh ?? p.strategyRaw ?? "",
          benefit: p.expectedBenefit ?? "",
          villageNo: p.villageNo ?? (p.village?.mooNo != null ? String(p.village.mooNo) : ""),
          villageName: p.village?.nameTh ?? p.villageNameRaw ?? "",
          waterSource: p.waterSourceName ?? "",
          lat: p.lat,
          long: p.lng,
        },
      })),
    };
  });
}
