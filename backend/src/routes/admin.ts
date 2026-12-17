import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import {
  hashPassword,
  requireAdmin,
  requireAuth,
  signToken,
  verifyPassword,
} from "../lib/auth.js";
import {
  ensureLocationHierarchy,
  ensureVillage,
  isValidThailandCoord,
  resolveProblemCategoryId,
  resolvePublicImageUrl,
  resolveStrategyId,
  resolveWaterTypeId,
  setPointGeometry,
  toFloat,
  toInt,
} from "../lib/geoHelper.js";
import { importWorkbook } from "../scripts/importCk.js";

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

const waterSourceInputSchema = z.object({
  province: z.string().trim().min(1),
  district: z.string().trim().min(1),
  subdistrict: z.string().trim().min(1),
  mooNo: z.coerce.number().int().nullable().optional(),
  village: z.string().trim().optional().default(""),
  waterName: z.string().trim().min(1),
  waterType: z.string().trim().min(1),
  width: z.coerce.number().nullable().optional(),
  length: z.coerce.number().nullable().optional(),
  depth: z.coerce.number().nullable().optional(),
  volume: z.coerce.number().optional().default(0),
  usage: z.string().trim().optional().default(""),
  usageDesc: z.string().trim().optional().default(""),
  problem: z.string().trim().optional().default(""),
  lat: z.coerce.number().nullable().optional(),
  lng: z.coerce.number().nullable().optional(),
});

const projectInputSchema = z.object({
  province: z.string().trim().min(1),
  district: z.string().trim().min(1),
  subdistrict: z.string().trim().min(1),
  projectName: z.string().trim().min(1),
  projectDetail: z.string().trim().optional().default(""),
  strategy: z.string().trim().optional().default(""),
  budgetYear: z.coerce.number().int().nullable().optional(),
  budgetAmount: z.coerce.number().optional().default(0),
  expectedBenefit: z.string().trim().optional().default(""),
  responsibleAgency: z.string().trim().optional().default(""),
  supportingAgency: z.string().trim().optional().default(""),
  villageNo: z.string().trim().optional().default(""),
  villageName: z.string().trim().optional().default(""),
  waterSourceName: z.string().trim().optional().default(""),
  lat: z.coerce.number().nullable().optional(),
  lng: z.coerce.number().nullable().optional(),
});

const MEDIA_DIR = process.env.MEDIA_DIR || "/data/media";

export async function adminRoutes(app: FastifyInstance) {
  // -------------------------------------------------------
  // Auth: POST /api/v1/auth/login & GET /api/v1/auth/me
  // -------------------------------------------------------
  app.post("/api/v1/auth/login", async (req, reply) => {
    const { username, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { username },
      include: {
        subdistrict: {
          select: {
            id: true,
            nameTh: true,
            district: { select: { nameTh: true, province: { select: { nameTh: true } } } },
          },
        },
      },
    });
    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      return reply.status(401).send({
        error: "InvalidCredentials",
        message: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",
      });
    }

    const token = signToken(user);
    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        subdistrictId: user.subdistrictId,
        subdistrict: user.subdistrict?.nameTh ?? null,
        district: user.subdistrict?.district.nameTh ?? null,
        province: user.subdistrict?.district.province.nameTh ?? null,
      },
    };
  });

  app.get("/api/v1/auth/me", { preHandler: [requireAuth] }, async (req) => {
    const me = await prisma.user.findUnique({
      where: { id: req.adminUser!.sub },
      include: {
        subdistrict: {
          select: {
            id: true,
            nameTh: true,
            district: { select: { nameTh: true, province: { select: { nameTh: true } } } },
          },
        },
      },
    });
    if (!me) return { user: req.adminUser };
    return {
      user: {
        id: me.id,
        username: me.username,
        displayName: me.displayName,
        role: me.role,
        subdistrictId: me.subdistrictId,
        subdistrict: me.subdistrict?.nameTh ?? null,
        district: me.subdistrict?.district.nameTh ?? null,
        province: me.subdistrict?.district.province.nameTh ?? null,
      },
    };
  });

  // -------------------------------------------------------
  // GET /api/v1/admin/overview — Health, Data Quality & Batches
  // -------------------------------------------------------
  app.get(
    "/api/v1/admin/overview",
    { preHandler: [requireAdmin] },
    async () => {
      const [
        totalWaterSources,
        totalProjects,
        totalProblems,
        missingGpsCount,
        missingPhotoCount,
        failedPhotoCount,
        syncedPhotoCount,
        pendingSubmissionsCount,
        wrongGpsRows,
        recentBatches,
      ] = await Promise.all([
        prisma.waterSource.count({ where: { deletedAt: null } }),
        prisma.project.count({ where: { deletedAt: null } }),
        prisma.waterProblem.count({ where: { deletedAt: null } }),
        prisma.waterSource.count({
          where: { deletedAt: null, OR: [{ lat: null }, { lng: null }] },
        }),
        prisma.waterSource.count({
          where: { deletedAt: null, imageSyncStatus: "NONE" },
        }),
        prisma.waterSource.count({
          where: { deletedAt: null, imageSyncStatus: "FAILED" },
        }),
        prisma.waterSource.count({
          where: { deletedAt: null, imageSyncStatus: "SYNCED" },
        }),
        prisma.fieldSubmission.count({
          where: { status: "PENDING_REVIEW" },
        }),
        prisma.$queryRaw<Array<{ cnt: bigint }>>`
          SELECT (
            (SELECT count(*) FROM water_sources w JOIN subdistricts s ON s.id = w.subdistrict_id
             WHERE w.deleted_at IS NULL AND w.geom IS NOT NULL AND s.boundary_geom IS NOT NULL
               AND ST_Distance(w.geom::geography, s.boundary_geom::geography) > 5000)
            +
            (SELECT count(*) FROM projects pr JOIN subdistricts s ON s.id = pr.subdistrict_id
             WHERE pr.deleted_at IS NULL AND pr.geom IS NOT NULL AND s.boundary_geom IS NOT NULL
               AND ST_Distance(pr.geom::geography, s.boundary_geom::geography) > 5000)
            +
            (SELECT count(*) FROM water_problems wp JOIN subdistricts s ON s.id = wp.subdistrict_id
             WHERE wp.deleted_at IS NULL AND wp.geom IS NOT NULL AND s.boundary_geom IS NOT NULL
               AND ST_Distance(wp.geom::geography, s.boundary_geom::geography) > 5000)
          ) AS cnt
        `,
        prisma.importBatch.findMany({
          take: 15,
          orderBy: { createdAt: "desc" },
          include: {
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
            _count: { select: { issues: true } },
          },
        }),
      ]);

      return {
        stats: {
          totalWaterSources,
          totalProjects,
          totalProblems,
          missingGpsCount,
          missingPhotoCount,
          failedPhotoCount,
          syncedPhotoCount,
          pendingSubmissionsCount,
          wrongGpsCount: Number(wrongGpsRows[0]?.cnt ?? 0),
        },
        recentBatches: recentBatches.map((b) => ({
          id: b.id,
          sourceType: b.sourceType,
          fileName: b.fileName,
          mode: b.mode,
          status: b.status,
          subdistrict: b.subdistrict?.nameTh ?? "",
          district: b.subdistrict?.district.nameTh ?? "",
          province: b.subdistrict?.district.province.nameTh ?? "",
          issueCount: b._count.issues,
          stats: b.statsJson,
          createdAt: b.createdAt,
        })),
      };
    },
  );

  // -------------------------------------------------------
  // GET /api/v1/admin/data-quality — Records needing attention
  // -------------------------------------------------------
  app.get(
    "/api/v1/admin/data-quality",
    { preHandler: [requireAdmin] },
    async (req) => {
      const q = z
        .object({
          issue: z
            .enum(["wrong_gps", "missing_gps", "failed_photo", "no_photo"])
            .optional()
            .default("missing_gps"),
          page: z.coerce.number().int().min(1).optional().default(1),
          pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
        })
        .parse(req.query);

      if (q.issue === "wrong_gps") {
        const offset = (q.page - 1) * q.pageSize;
        const rows = await prisma.$queryRaw<
          Array<{
            entity_type: string;
            id: number;
            name: string;
            province: string;
            district: string;
            subdistrict: string;
            lat: number;
            lng: number;
            dist_km: number;
            type_label: string;
            moo_no: number | null;
            village_name: string | null;
          }>
        >`
          WITH outliers AS (
            SELECT 'water_source'::text AS entity_type, w.id, w.water_name AS name,
                   p.name_th AS province, d.name_th AS district, s.name_th AS subdistrict,
                   w.lat, w.lng,
                   ROUND((ST_Distance(w.geom::geography, s.boundary_geom::geography)/1000.0)::numeric, 1)::double precision AS dist_km,
                   COALESCE(wt.name_th, w.water_type_raw, '')::text AS type_label,
                   w.moo_no, w.village_name_raw AS village_name
            FROM water_sources w
            LEFT JOIN water_types wt ON wt.id = w.water_type_id
            JOIN subdistricts s ON s.id = w.subdistrict_id
            JOIN districts d ON d.id = s.district_id
            JOIN provinces p ON p.id = d.province_id
            WHERE w.deleted_at IS NULL AND w.geom IS NOT NULL AND s.boundary_geom IS NOT NULL
              AND ST_Distance(w.geom::geography, s.boundary_geom::geography) > 5000
            UNION ALL
            SELECT 'project'::text, pr.id, pr.project_name,
                   p.name_th, d.name_th, s.name_th,
                   pr.lat, pr.lng,
                   ROUND((ST_Distance(pr.geom::geography, s.boundary_geom::geography)/1000.0)::numeric, 1)::double precision,
                   COALESCE(st.name_th, pr.strategy_raw, '')::text,
                   NULL::integer, pr.village_name
            FROM projects pr
            LEFT JOIN strategies st ON st.id = pr.strategy_id
            JOIN subdistricts s ON s.id = pr.subdistrict_id
            JOIN districts d ON d.id = s.district_id
            JOIN provinces p ON p.id = d.province_id
            WHERE pr.deleted_at IS NULL AND pr.geom IS NOT NULL AND s.boundary_geom IS NOT NULL
              AND ST_Distance(pr.geom::geography, s.boundary_geom::geography) > 5000
            UNION ALL
            SELECT 'water_problem'::text, wp.id,
                   COALESCE(NULLIF(wp.problem_area_desc, ''), wp.problem_category_raw, 'จุดปัญหาด้านน้ำ'),
                   p.name_th, d.name_th, s.name_th,
                   wp.lat, wp.lng,
                   ROUND((ST_Distance(wp.geom::geography, s.boundary_geom::geography)/1000.0)::numeric, 1)::double precision,
                   COALESCE(wp.problem_category_raw, '')::text,
                   wp.moo_no, wp.village_name_raw
            FROM water_problems wp
            JOIN subdistricts s ON s.id = wp.subdistrict_id
            JOIN districts d ON d.id = s.district_id
            JOIN provinces p ON p.id = d.province_id
            WHERE wp.deleted_at IS NULL AND wp.geom IS NOT NULL AND s.boundary_geom IS NOT NULL
              AND ST_Distance(wp.geom::geography, s.boundary_geom::geography) > 5000
          )
          SELECT * FROM outliers
          ORDER BY dist_km DESC, entity_type ASC, id ASC
          LIMIT ${q.pageSize} OFFSET ${offset}
        `;

        const totalRows = await prisma.$queryRaw<Array<{ cnt: bigint }>>`
          SELECT (
            (SELECT count(*) FROM water_sources w JOIN subdistricts s ON s.id = w.subdistrict_id
             WHERE w.deleted_at IS NULL AND w.geom IS NOT NULL AND s.boundary_geom IS NOT NULL
               AND ST_Distance(w.geom::geography, s.boundary_geom::geography) > 5000)
            +
            (SELECT count(*) FROM projects pr JOIN subdistricts s ON s.id = pr.subdistrict_id
             WHERE pr.deleted_at IS NULL AND pr.geom IS NOT NULL AND s.boundary_geom IS NOT NULL
               AND ST_Distance(pr.geom::geography, s.boundary_geom::geography) > 5000)
            +
            (SELECT count(*) FROM water_problems wp JOIN subdistricts s ON s.id = wp.subdistrict_id
             WHERE wp.deleted_at IS NULL AND wp.geom IS NOT NULL AND s.boundary_geom IS NOT NULL
               AND ST_Distance(wp.geom::geography, s.boundary_geom::geography) > 5000)
          ) AS cnt
        `;

        return {
          total: Number(totalRows[0]?.cnt ?? 0),
          page: q.page,
          pageSize: q.pageSize,
          items: rows.map((r) => ({
            entityType: r.entity_type,
            id: r.id,
            name: r.name,
            type: r.type_label,
            province: r.province,
            district: r.district,
            subdistrict: r.subdistrict,
            moo: r.moo_no,
            village: r.village_name ?? "",
            lat: r.lat,
            lng: r.lng,
            distanceKm: r.dist_km,
            imageSyncStatus: "NONE",
            originalImageUrl: "",
            image: "",
          })),
        };
      }

      const where =
        q.issue === "missing_gps"
          ? { deletedAt: null, OR: [{ lat: null }, { lng: null }] }
          : q.issue === "failed_photo"
            ? { deletedAt: null, imageSyncStatus: "FAILED" }
            : { deletedAt: null, imageSyncStatus: "NONE" };

      const [total, rows] = await Promise.all([
        prisma.waterSource.count({ where }),
        prisma.waterSource.findMany({
          where,
          include: {
            waterType: { select: { nameTh: true } },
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
          orderBy: { id: "asc" },
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
      ]);

      return {
        total,
        page: q.page,
        pageSize: q.pageSize,
        items: rows.map((r) => ({
          id: r.id,
          name: r.waterName,
          type: r.waterType?.nameTh ?? r.waterTypeRaw ?? "",
          province: r.subdistrict.district.province.nameTh,
          district: r.subdistrict.district.nameTh,
          subdistrict: r.subdistrict.nameTh,
          moo: r.mooNo,
          village: r.villageNameRaw ?? "",
          width: r.widthM ?? 0,
          length: r.lengthM ?? 0,
          depth: r.depthM ?? 0,
          volume: r.volumeM3 ?? 0,
          usage: r.usage ?? "",
          problem: r.problemText ?? "",
          lat: r.lat,
          lng: r.lng,
          imageSyncStatus: r.imageSyncStatus,
          originalImageUrl: r.originalImageUrl ?? "",
          image: resolvePublicImageUrl(r.localImagePath, r.originalImageUrl, r.imageSyncStatus),
        })),
      };
    },
  );

  // -------------------------------------------------------
  // PATCH /api/v1/admin/coords/:entityType/:id — Quick GPS correction
  // -------------------------------------------------------
  app.patch(
    "/api/v1/admin/coords/:entityType/:id",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const params = z
        .object({
          entityType: z.enum(["water_source", "project", "water_problem"]),
          id: z.coerce.number().int().positive(),
        })
        .parse(req.params);

      const body = z
        .object({
          lat: z.coerce.number().min(-90).max(90).nullable(),
          lng: z.coerce.number().min(-180).max(180).nullable(),
        })
        .parse(req.body);

      const validCoord = isValidThailandCoord(body.lat, body.lng);
      if (body.lat !== null && body.lng !== null && !validCoord) {
        return reply.status(400).send({
          error: "InvalidCoordinates",
          message: "พิกัดต้องอยู่ในขอบเขตประเทศไทย (Lat 5–21, Lng 97–106)",
        });
      }

      const lat = validCoord ? body.lat : null;
      const lng = validCoord ? body.lng : null;

      const tableName =
        params.entityType === "water_source"
          ? "water_sources"
          : params.entityType === "project"
            ? "projects"
            : "water_problems";

      await prisma.$transaction(async (tx) => {
        if (params.entityType === "water_source") {
          await tx.waterSource.update({
            where: { id: params.id },
            data: { lat, lng, isManuallyEdited: true },
          });
        } else if (params.entityType === "project") {
          await tx.project.update({
            where: { id: params.id },
            data: { lat, lng },
          });
        } else {
          await tx.waterProblem.update({
            where: { id: params.id },
            data: { lat, lng },
          });
        }
        await setPointGeometry(tx, tableName, params.id, lat, lng);
      });

      return { id: params.id, entityType: params.entityType, lat, lng, message: "อัปเดตพิกัด GPS เรียบร้อยแล้ว" };
    },
  );

  // -------------------------------------------------------
  // Water Sources CRUD
  // -------------------------------------------------------
  app.post(
    "/api/v1/admin/water-sources",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const body = waterSourceInputSchema.parse(req.body);
      const validCoord = isValidThailandCoord(body.lat ?? null, body.lng ?? null);
      const lat = validCoord ? (body.lat as number) : null;
      const lng = validCoord ? (body.lng as number) : null;

      const created = await prisma.$transaction(async (tx) => {
        const loc = await ensureLocationHierarchy(
          tx,
          body.province,
          body.district,
          body.subdistrict,
        );
        const village = await ensureVillage(
          tx,
          loc.subdistrict.id,
          body.mooNo ?? null,
          body.village || null,
        );
        const waterTypeId = await resolveWaterTypeId(tx, body.waterType);

        const saved = await tx.waterSource.create({
          data: {
            ec5Uuid: `manual-${crypto.randomUUID()}`,
            subdistrictId: loc.subdistrict.id,
            villageId: village?.id ?? null,
            waterTypeId,
            waterTypeRaw: body.waterType,
            mooNo: body.mooNo ?? null,
            villageNameRaw: body.village || null,
            waterName: body.waterName,
            widthM: body.width ?? null,
            lengthM: body.length ?? null,
            depthM: body.depth ?? null,
            volumeM3: body.volume ?? 0,
            usage: body.usage || null,
            usageDesc: body.usageDesc || null,
            problemText: body.problem || null,
            lat,
            lng,
            sourceOrigin: "ADMIN_UI",
            isManuallyEdited: true,
          },
        });
        await setPointGeometry(tx, "water_sources", saved.id, lat, lng);
        return saved;
      });

      return reply.status(201).send({ id: created.id, message: "เพิ่มแหล่งน้ำเรียบร้อยแล้ว" });
    },
  );

  app.patch(
    "/api/v1/admin/water-sources/:id",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: "Invalid id" });
      }
      const body = waterSourceInputSchema.partial().parse(req.body);

      const existing = await prisma.waterSource.findFirst({
        where: { id, deletedAt: null },
      });
      if (!existing) {
        return reply.status(404).send({ error: "Water source not found" });
      }

      await prisma.$transaction(async (tx) => {
        let subdistrictId = existing.subdistrictId;
        if (body.province && body.district && body.subdistrict) {
          const loc = await ensureLocationHierarchy(
            tx,
            body.province,
            body.district,
            body.subdistrict,
          );
          subdistrictId = loc.subdistrict.id;
        }
        const waterTypeId =
          body.waterType !== undefined
            ? await resolveWaterTypeId(tx, body.waterType)
            : existing.waterTypeId;

        const nextLat = body.lat !== undefined ? body.lat : existing.lat;
        const nextLng = body.lng !== undefined ? body.lng : existing.lng;
        const validCoord = isValidThailandCoord(nextLat ?? null, nextLng ?? null);
        const lat = validCoord ? (nextLat as number) : null;
        const lng = validCoord ? (nextLng as number) : null;

        await tx.waterSource.update({
          where: { id },
          data: {
            subdistrictId,
            waterTypeId,
            ...(body.waterType !== undefined ? { waterTypeRaw: body.waterType } : {}),
            ...(body.waterName !== undefined ? { waterName: body.waterName } : {}),
            ...(body.mooNo !== undefined ? { mooNo: body.mooNo } : {}),
            ...(body.village !== undefined ? { villageNameRaw: body.village || null } : {}),
            ...(body.width !== undefined ? { widthM: body.width } : {}),
            ...(body.length !== undefined ? { lengthM: body.length } : {}),
            ...(body.depth !== undefined ? { depthM: body.depth } : {}),
            ...(body.volume !== undefined ? { volumeM3: body.volume } : {}),
            ...(body.usage !== undefined ? { usage: body.usage || null } : {}),
            ...(body.usageDesc !== undefined ? { usageDesc: body.usageDesc || null } : {}),
            ...(body.problem !== undefined ? { problemText: body.problem || null } : {}),
            lat,
            lng,
            isManuallyEdited: true,
          },
        });
        await setPointGeometry(tx, "water_sources", id, lat, lng);
      });

      return { id, message: "บันทึกการแก้ไขแหล่งน้ำเรียบร้อยแล้ว" };
    },
  );

  app.delete(
    "/api/v1/admin/water-sources/:id",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: "Invalid id" });
      }
      await prisma.waterSource.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      return { id, message: "ลบข้อมูลแหล่งน้ำเรียบร้อยแล้ว (Soft Delete)" };
    },
  );

  // Photo upload for a Water Source -> saved to MEDIA_DIR/water-sources/
  app.post(
    "/api/v1/admin/water-sources/:id/photo",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: "Invalid id" });
      }
      const existing = await prisma.waterSource.findFirst({
        where: { id, deletedAt: null },
      });
      if (!existing) {
        return reply.status(404).send({ error: "Water source not found" });
      }

      const file = await req.file();
      if (!file) {
        return reply.status(400).send({ error: "กรุณาเลือกไฟล์รูปภาพ" });
      }

      const ext = path.extname(file.filename || ".jpg").toLowerCase();
      const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
      const fileName = `ws-${id}-${Date.now()}${safeExt}`;
      const targetDir = path.join(MEDIA_DIR, "water-sources");
      fs.mkdirSync(targetDir, { recursive: true });
      const targetPath = path.join(targetDir, fileName);

      const buf = await file.toBuffer();
      fs.writeFileSync(targetPath, buf);

      const relPath = `water-sources/${fileName}`;
      await prisma.waterSource.update({
        where: { id },
        data: {
          localImagePath: relPath,
          imageSyncStatus: "SYNCED",
          isManuallyEdited: true,
        },
      });

      return {
        id,
        image: `/media/${relPath}`,
        message: "อัปโหลดรูปภาพเรียบร้อยแล้ว",
      };
    },
  );

  // -------------------------------------------------------
  // Projects CRUD
  // -------------------------------------------------------
  app.post(
    "/api/v1/admin/projects",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const body = projectInputSchema.parse(req.body);
      const validCoord = isValidThailandCoord(body.lat ?? null, body.lng ?? null);
      const lat = validCoord ? (body.lat as number) : null;
      const lng = validCoord ? (body.lng as number) : null;

      const created = await prisma.$transaction(async (tx) => {
        const loc = await ensureLocationHierarchy(
          tx,
          body.province,
          body.district,
          body.subdistrict,
        );
        const strategyId = await resolveStrategyId(tx, body.strategy);
        const saved = await tx.project.create({
          data: {
            subdistrictId: loc.subdistrict.id,
            strategyId,
            strategyRaw: body.strategy || null,
            projectName: body.projectName,
            projectDetail: body.projectDetail || null,
            budgetYear: body.budgetYear ?? null,
            budgetAmount: body.budgetAmount ?? 0,
            expectedBenefit: body.expectedBenefit || null,
            responsibleAgency: body.responsibleAgency || null,
            supportingAgency: body.supportingAgency || null,
            villageNo: body.villageNo || null,
            villageNameRaw: body.villageName || null,
            waterSourceName: body.waterSourceName || null,
            lat,
            lng,
            externalRowHash: `admin-${crypto.randomUUID()}`,
          },
        });
        await setPointGeometry(tx, "projects", saved.id, lat, lng);
        return saved;
      });

      return reply.status(201).send({ id: created.id, message: "เพิ่มโครงการเรียบร้อยแล้ว" });
    },
  );

  app.patch(
    "/api/v1/admin/projects/:id",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: "Invalid id" });
      }
      const body = projectInputSchema.partial().parse(req.body);
      const existing = await prisma.project.findFirst({ where: { id, deletedAt: null } });
      if (!existing) {
        return reply.status(404).send({ error: "Project not found" });
      }

      await prisma.$transaction(async (tx) => {
        let subdistrictId = existing.subdistrictId;
        if (body.province && body.district && body.subdistrict) {
          const loc = await ensureLocationHierarchy(
            tx,
            body.province,
            body.district,
            body.subdistrict,
          );
          subdistrictId = loc.subdistrict.id;
        }
        const strategyId =
          body.strategy !== undefined
            ? await resolveStrategyId(tx, body.strategy)
            : existing.strategyId;

        const nextLat = body.lat !== undefined ? body.lat : existing.lat;
        const nextLng = body.lng !== undefined ? body.lng : existing.lng;
        const validCoord = isValidThailandCoord(nextLat ?? null, nextLng ?? null);
        const lat = validCoord ? (nextLat as number) : null;
        const lng = validCoord ? (nextLng as number) : null;

        await tx.project.update({
          where: { id },
          data: {
            subdistrictId,
            strategyId,
            ...(body.strategy !== undefined ? { strategyRaw: body.strategy || null } : {}),
            ...(body.projectName !== undefined ? { projectName: body.projectName } : {}),
            ...(body.projectDetail !== undefined ? { projectDetail: body.projectDetail || null } : {}),
            ...(body.budgetYear !== undefined ? { budgetYear: body.budgetYear } : {}),
            ...(body.budgetAmount !== undefined ? { budgetAmount: body.budgetAmount } : {}),
            ...(body.expectedBenefit !== undefined ? { expectedBenefit: body.expectedBenefit || null } : {}),
            ...(body.responsibleAgency !== undefined ? { responsibleAgency: body.responsibleAgency || null } : {}),
            ...(body.supportingAgency !== undefined ? { supportingAgency: body.supportingAgency || null } : {}),
            ...(body.villageNo !== undefined ? { villageNo: body.villageNo || null } : {}),
            ...(body.villageName !== undefined ? { villageNameRaw: body.villageName || null } : {}),
            ...(body.waterSourceName !== undefined ? { waterSourceName: body.waterSourceName || null } : {}),
            lat,
            lng,
          },
        });
        await setPointGeometry(tx, "projects", id, lat, lng);
      });

      return { id, message: "บันทึกการแก้ไขโครงการเรียบร้อยแล้ว" };
    },
  );

  app.delete(
    "/api/v1/admin/projects/:id",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: "Invalid id" });
      }
      await prisma.project.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      return { id, message: "ลบโครงการเรียบร้อยแล้ว (Soft Delete)" };
    },
  );

  // -------------------------------------------------------
  // POST /api/v1/admin/import/ck — Web CK Excel Upload (Dry-Run or Commit)
  // -------------------------------------------------------
  app.post(
    "/api/v1/admin/import/ck",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const q = z
        .object({
          mode: z.enum(["dry-run", "commit"]).optional().default("dry-run"),
          force: z.enum(["true", "false"]).optional().default("false"),
        })
        .parse(req.query);

      const file = await req.file();
      if (!file) {
        return reply.status(400).send({ error: "กรุณาอัปโหลดไฟล์ .xlsx" });
      }
      if (!file.filename.toLowerCase().endsWith(".xlsx")) {
        return reply
          .status(400)
          .send({ error: "รองรับเฉพาะไฟล์ Excel นามสกุล .xlsx เท่านั้น" });
      }

      const tmpPath = path.join(
        os.tmpdir(),
        `ck-upload-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.xlsx`,
      );
      try {
        const buf = await file.toBuffer();
        fs.writeFileSync(tmpPath, buf);
        const result = await importWorkbook(tmpPath, {
          commit: q.mode === "commit",
          force: q.force === "true",
          includeBaselines: true,
          displayFileName: file.filename,
        });
        return result;
      } finally {
        if (fs.existsSync(tmpPath)) {
          fs.unlinkSync(tmpPath);
        }
      }
    },
  );

  // -------------------------------------------------------
  // ADMIN REVIEW QUEUE: Inspect, Approve & Publish, Send Back, Reject
  // -------------------------------------------------------
  app.get(
    "/api/v1/admin/submissions",
    { preHandler: [requireAdmin] },
    async (req) => {
      const q = z
        .object({
          status: z.string().trim().optional().default("PENDING_REVIEW"),
          entityType: z.string().trim().optional().default(""),
          subdistrictId: z.coerce.number().int().positive().optional(),
        })
        .parse(req.query);

      const rows = await prisma.fieldSubmission.findMany({
        where: {
          ...(q.status && q.status !== "ALL" ? { status: q.status } : {}),
          ...(q.entityType ? { entityType: q.entityType } : {}),
          ...(q.subdistrictId ? { subdistrictId: q.subdistrictId } : {}),
        },
        include: {
          submittedBy: { select: { id: true, username: true, displayName: true } },
          reviewedBy: { select: { displayName: true } },
          subdistrict: {
            select: {
              id: true,
              nameTh: true,
              district: { select: { nameTh: true, province: { select: { nameTh: true } } } },
            },
          },
          reviews: {
            orderBy: { createdAt: "desc" },
            include: { reviewer: { select: { displayName: true, role: true } } },
          },
        },
        orderBy: [{ createdAt: "desc" }],
        take: 150,
      });

      // Check with PostGIS whether each submission's GPS falls inside its assigned Tambon polygon
      const gpsCheckMap = new Map<number, boolean | null>();
      for (const r of rows) {
        if (r.lat != null && r.lng != null) {
          const check = await prisma.$queryRaw<Array<{ inside: boolean | null }>>`
            SELECT CASE
              WHEN boundary_geom IS NULL THEN NULL
              ELSE ST_Contains(boundary_geom, ST_SetSRID(ST_MakePoint(${r.lng}, ${r.lat}), 4326))
            END AS inside
            FROM subdistricts
            WHERE id = ${r.subdistrictId}
          `;
          gpsCheckMap.set(r.id, check[0]?.inside ?? null);
        } else {
          gpsCheckMap.set(r.id, null);
        }
      }

      return {
        total: rows.length,
        items: rows.map((r) => ({
          id: r.id,
          entityType: r.entityType,
          actionType: r.actionType,
          targetRecordId: r.targetRecordId,
          subdistrictId: r.subdistrictId,
          subdistrict: r.subdistrict.nameTh,
          district: r.subdistrict.district.nameTh,
          province: r.subdistrict.district.province.nameTh,
          status: r.status,
          payload: r.payloadJson,
          photoPath: r.photoPath,
          photoUrl: r.photoPath ? `/media/${r.photoPath}` : "",
          lat: r.lat,
          lng: r.lng,
          gpsInsideTambon: gpsCheckMap.get(r.id) ?? null,
          reviewNote: r.reviewNote ?? "",
          submittedBy: r.submittedBy.displayName,
          submittedByUsername: r.submittedBy.username,
          reviewedBy: r.reviewedBy?.displayName ?? "",
          reviewedAt: r.reviewedAt,
          publishedRecordId: r.publishedRecordId,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
          reviews: r.reviews.map((rev) => ({
            id: rev.id,
            action: rev.action,
            comment: rev.comment ?? "",
            reviewerName: rev.reviewer.displayName,
            reviewerRole: rev.reviewer.role,
            createdAt: rev.createdAt,
          })),
        })),
      };
    },
  );

  app.post(
    "/api/v1/admin/submissions/:id/approve",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.status(400).send({ error: "InvalidId" });
      }
      const { comment } = z
        .object({ comment: z.string().trim().optional().default("") })
        .parse(req.body || {});

      const sub = await prisma.fieldSubmission.findUnique({ where: { id } });
      if (!sub) return reply.status(404).send({ error: "NotFound" });
      if (sub.status === "APPROVED") {
        return reply.status(400).send({ error: "AlreadyApproved", message: "รายการนี้ได้รับการอนุมัติไปแล้ว" });
      }

      const payload = (sub.payloadJson || {}) as Record<string, unknown>;
      const validCoord = isValidThailandCoord(sub.lat, sub.lng);
      const lat = validCoord ? sub.lat : null;
      const lng = validCoord ? sub.lng : null;

      // Copy uploaded photo from submissions/ to water-sources/ when publishing a water source
      let promotedPhotoRelPath: string | null = null;
      if (sub.entityType === "WATER_SOURCE" && sub.photoPath) {
        const srcFull = path.join(MEDIA_DIR, sub.photoPath);
        if (fs.existsSync(srcFull)) {
          const ext = path.extname(srcFull) || ".jpg";
          const destName = `field-${sub.id}-${Date.now()}${ext}`;
          const destDir = path.join(MEDIA_DIR, "water-sources");
          fs.mkdirSync(destDir, { recursive: true });
          fs.copyFileSync(srcFull, path.join(destDir, destName));
          promotedPhotoRelPath = `water-sources/${destName}`;
        }
      }

      const publishedId = await prisma.$transaction(async (tx) => {
        let recordId: number;

        if (sub.entityType === "WATER_SOURCE") {
          const mooNo = toInt(payload.mooNo);
          const villageName = String(payload.village || "").trim() || null;
          const village = await ensureVillage(tx, sub.subdistrictId, mooNo, villageName);
          const waterTypeRaw = String(payload.waterType || payload.type || "").trim();
          const waterTypeId = await resolveWaterTypeId(tx, waterTypeRaw || null);
          const subType = String(payload.subType || "").trim() || null;
          const widthM = toFloat(payload.width);
          const lengthM = toFloat(payload.length);
          const depthM = toFloat(payload.depth) ?? toFloat(payload.wellDepthM);
          const volumeM3 = toFloat(payload.volume) ?? toFloat(payload.tankCapacityM3) ?? 0;

          const extraAttributes: Record<string, unknown> = {};
          for (const key of [
            "wellDiameterM",
            "depthFromWaterM",
            "pumpType",
            "pumpHorsepower",
            "wellDepthM",
            "pumpingMonths",
            "pumpingDaysPerMonth",
            "pumpingHoursPerDay",
          ]) {
            const val = payload[key];
            if (val !== null && val !== undefined && val !== "" && (!Array.isArray(val) || val.length > 0)) {
              extraAttributes[key] = val;
            }
          }
          const hasExtra =
            Object.keys(extraAttributes).length > 0 ||
            Boolean(payload.boreholeDiameterInch) ||
            Boolean(payload.tankCapacityM3) ||
            Boolean(payload.rawWaterOrigin) ||
            Boolean(payload.conditionStatus) ||
            Boolean(payload.benefitHouseholds);

          if (sub.actionType === "UPDATE" && sub.targetRecordId) {
            const updated = await tx.waterSource.update({
              where: { id: sub.targetRecordId },
              data: {
                villageId: village?.id ?? undefined,
                mooNo: mooNo ?? undefined,
                villageNameRaw: villageName ?? undefined,
                waterTypeId,
                waterTypeRaw: waterTypeRaw || undefined,
                subType: subType ?? undefined,
                waterName: String(payload.waterName || payload.name || "ไม่ระบุชื่อแหล่งน้ำ").trim(),
                widthM,
                lengthM,
                depthM,
                volumeM3,
                usage: String(payload.usage || "").trim() || null,
                usageDesc: String(payload.usageDesc || "").trim() || null,
                problemText: String(payload.problem || "").trim() || null,
                ...(lat != null && lng != null ? { lat, lng } : {}),
                ...(promotedPhotoRelPath
                  ? { localImagePath: promotedPhotoRelPath, imageSyncStatus: "SYNCED" }
                  : {}),
                isManuallyEdited: true,
              },
            });
            recordId = updated.id;
          } else {
            const created = await tx.waterSource.create({
              data: {
                ec5Uuid: `field-${sub.id}-${crypto.randomUUID().slice(0, 8)}`,
                subdistrictId: sub.subdistrictId,
                villageId: village?.id ?? null,
                mooNo,
                villageNameRaw: villageName,
                waterTypeId,
                waterTypeRaw: waterTypeRaw || null,
                subType,
                waterName: String(payload.waterName || payload.name || "ไม่ระบุชื่อแหล่งน้ำ").trim(),
                widthM,
                lengthM,
                depthM,
                volumeM3,
                usage: String(payload.usage || "").trim() || null,
                usageDesc: String(payload.usageDesc || "").trim() || null,
                problemText: String(payload.problem || "").trim() || null,
                lat,
                lng,
                localImagePath: promotedPhotoRelPath,
                imageSyncStatus: promotedPhotoRelPath ? "SYNCED" : "NONE",
                sourceOrigin: "FIELD_APP",
                isManuallyEdited: true,
              },
            });
            recordId = created.id;
            // Record matching water_storage_entries row for KPI storage & Epicollect5 type-specific attributes
            if (volumeM3 > 0 || hasExtra) {
              await tx.waterStorageEntry.create({
                data: {
                  waterSourceId: created.id,
                  ec5Uuid: created.ec5Uuid,
                  subdistrictId: sub.subdistrictId,
                  villageId: village?.id ?? null,
                  waterTypeId,
                  waterTypeRaw: waterTypeRaw || null,
                  subType,
                  sourceSheet: "CK004",
                  waterName: created.waterName,
                  widthM,
                  lengthM,
                  depthM,
                  storageVolumeM3: volumeM3,
                  boreholeDiameterInch: toFloat(payload.boreholeDiameterInch),
                  tankCapacityM3: toFloat(payload.tankCapacityM3),
                  rawWaterOrigin: String(payload.rawWaterOrigin || "").trim() || null,
                  conditionStatus: String(payload.conditionStatus || "").trim() || null,
                  benefitHouseholds: toInt(payload.benefitHouseholds),
                  extraAttributes:
                    Object.keys(extraAttributes).length > 0 ? (extraAttributes as object) : undefined,
                  externalRowHash: `field-st-${sub.id}-${Date.now()}`,
                },
              });
            }
          }
          if (lat != null && lng != null) {
            await setPointGeometry(tx, "water_sources", recordId, lat, lng);
          }
        } else if (sub.entityType === "WATER_PROBLEM") {
          const mooNo = toInt(payload.mooNo);
          const villageName = String(payload.village || "").trim() || null;
          const village = await ensureVillage(tx, sub.subdistrictId, mooNo, villageName);
          const catRaw = String(payload.category || "น้ำเพื่อการผลิต").trim();
          const catId = await resolveProblemCategoryId(tx, catRaw);

          if (sub.actionType === "UPDATE" && sub.targetRecordId) {
            const updated = await tx.waterProblem.update({
              where: { id: sub.targetRecordId },
              data: {
                villageId: village?.id ?? undefined,
                mooNo: mooNo ?? undefined,
                villageNameRaw: villageName ?? undefined,
                problemCategoryId: catId,
                problemCategoryRaw: catRaw,
                problemAreaDesc: String(payload.desc || "").trim() || null,
                affectedHouseholds: toInt(payload.affectedHouseholds),
                affectedAreaRai: toFloat(payload.affectedAreaRai),
                occurrencePeriod: String(payload.occurrencePeriod || "").trim() || null,
                ...(lat != null && lng != null ? { lat, lng } : {}),
              },
            });
            recordId = updated.id;
          } else {
            const created = await tx.waterProblem.create({
              data: {
                subdistrictId: sub.subdistrictId,
                villageId: village?.id ?? null,
                mooNo,
                villageNameRaw: villageName,
                problemCategoryId: catId,
                problemCategoryRaw: catRaw,
                problemAreaDesc: String(payload.desc || "").trim() || null,
                affectedHouseholds: toInt(payload.affectedHouseholds),
                affectedAreaRai: toFloat(payload.affectedAreaRai),
                occurrencePeriod: String(payload.occurrencePeriod || "").trim() || null,
                lat,
                lng,
                externalRowHash: `field-wp-${sub.id}-${Date.now()}`,
              },
            });
            recordId = created.id;
          }
          if (lat != null && lng != null) {
            await setPointGeometry(tx, "water_problems", recordId, lat, lng);
          }
        } else {
          // PROJECT
          const strategyRaw = String(payload.strategy || "").trim();
          const strategyId = await resolveStrategyId(tx, strategyRaw || null);
          const dataObj = {
            strategyId,
            strategyRaw: strategyRaw || null,
            projectName: String(payload.projectName || "ไม่ระบุชื่อโครงการ").trim(),
            projectDetail: String(payload.projectDetail || "").trim() || null,
            budgetYear: toInt(payload.budgetYear),
            budgetAmount: toFloat(payload.budgetAmount) ?? 0,
            expectedBenefit: String(payload.expectedBenefit || "").trim() || null,
            responsibleAgency: String(payload.responsibleAgency || "").trim() || null,
            supportingAgency: String(payload.supportingAgency || "").trim() || null,
            villageNo: String(payload.villageNo || "").trim() || null,
            villageNameRaw: String(payload.villageName || "").trim() || null,
            waterSourceName: String(payload.waterSourceName || "").trim() || null,
            ...(lat != null && lng != null ? { lat, lng } : {}),
          };

          if (sub.actionType === "UPDATE" && sub.targetRecordId) {
            const updated = await tx.project.update({
              where: { id: sub.targetRecordId },
              data: dataObj,
            });
            recordId = updated.id;
          } else {
            const created = await tx.project.create({
              data: {
                ...dataObj,
                subdistrictId: sub.subdistrictId,
                externalRowHash: `field-pr-${sub.id}-${Date.now()}`,
              },
            });
            recordId = created.id;
          }
          if (lat != null && lng != null) {
            await setPointGeometry(tx, "projects", recordId, lat, lng);
          }
        }

        await tx.fieldSubmission.update({
          where: { id: sub.id },
          data: {
            status: "APPROVED",
            reviewNote: comment || null,
            reviewedById: req.adminUser!.sub,
            reviewedAt: new Date(),
            publishedRecordId: recordId,
          },
        });

        await tx.submissionReview.create({
          data: {
            submissionId: sub.id,
            reviewerId: req.adminUser!.sub,
            action: "APPROVED",
            comment: comment || "อนุมัติและเผยแพร่ขึ้นระบบเรียบร้อยแล้ว",
          },
        });

        return recordId;
      });

      return {
        id: sub.id,
        publishedRecordId: publishedId,
        message: "อนุมัติและเผยแพร่ข้อมูลขึ้นแดชบอร์ดเรียบร้อยแล้ว",
      };
    },
  );

  app.post(
    "/api/v1/admin/submissions/:id/revise",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) return reply.status(400).send({ error: "InvalidId" });
      const { comment } = z
        .object({ comment: z.string().trim().min(1, "กรุณาระบุสิ่งที่ต้องการให้เจ้าหน้าที่แก้ไข") })
        .parse(req.body);

      await prisma.fieldSubmission.update({
        where: { id },
        data: {
          status: "NEEDS_REVISION",
          reviewNote: comment,
          reviewedById: req.adminUser!.sub,
          reviewedAt: new Date(),
          reviews: {
            create: {
              reviewerId: req.adminUser!.sub,
              action: "NEEDS_REVISION",
              comment,
            },
          },
        },
      });
      return { id, status: "NEEDS_REVISION", message: "ส่งกลับให้เจ้าหน้าที่แก้ไขเรียบร้อยแล้ว" };
    },
  );

  app.post(
    "/api/v1/admin/submissions/:id/reject",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) return reply.status(400).send({ error: "InvalidId" });
      const { comment } = z
        .object({ comment: z.string().trim().optional().default("ข้อมูลซ้ำหรือไม่ถูกต้อง") })
        .parse(req.body || {});

      await prisma.fieldSubmission.update({
        where: { id },
        data: {
          status: "REJECTED",
          reviewNote: comment,
          reviewedById: req.adminUser!.sub,
          reviewedAt: new Date(),
          reviews: {
            create: {
              reviewerId: req.adminUser!.sub,
              action: "REJECTED",
              comment,
            },
          },
        },
      });
      return { id, status: "REJECTED", message: "ปฏิเสธรายการเรียบร้อยแล้ว" };
    },
  );

  // -------------------------------------------------------
  // ADMIN USER & ROLE MANAGEMENT (OFFICER / ADMIN)
  // -------------------------------------------------------
  app.get(
    "/api/v1/admin/users",
    { preHandler: [requireAdmin] },
    async () => {
      const users = await prisma.user.findMany({
        include: {
          subdistrict: {
            select: {
              id: true,
              nameTh: true,
              district: { select: { nameTh: true, province: { select: { nameTh: true } } } },
            },
          },
          _count: { select: { submissions: true } },
        },
        orderBy: [{ role: "asc" }, { id: "asc" }],
      });

      return {
        items: users.map((u) => ({
          id: u.id,
          username: u.username,
          displayName: u.displayName,
          role: u.role,
          isActive: u.isActive,
          subdistrictId: u.subdistrictId,
          subdistrict: u.subdistrict?.nameTh ?? null,
          district: u.subdistrict?.district.nameTh ?? null,
          province: u.subdistrict?.district.province.nameTh ?? null,
          submissionCount: u._count.submissions,
          createdAt: u.createdAt,
        })),
      };
    },
  );

  app.post(
    "/api/v1/admin/users",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const body = z
        .object({
          username: z.string().trim().min(3),
          displayName: z.string().trim().min(1),
          password: z.string().min(4),
          role: z.enum(["ADMIN", "OFFICER"]).default("OFFICER"),
          subdistrictId: z.coerce.number().int().positive().nullable().optional(),
        })
        .parse(req.body);

      if (body.role === "OFFICER" && !body.subdistrictId) {
        return reply.status(400).send({
          error: "MissingTambon",
          message: "กรุณากำหนดตำบลรับผิดชอบสำหรับเจ้าหน้าที่เก็บข้อมูล",
        });
      }

      const exists = await prisma.user.findUnique({ where: { username: body.username } });
      if (exists) {
        return reply.status(409).send({
          error: "DuplicateUsername",
          message: `ชื่อผู้ใช้ "${body.username}" มีอยู่ในระบบแล้ว`,
        });
      }

      const created = await prisma.user.create({
        data: {
          username: body.username,
          displayName: body.displayName,
          role: body.role,
          subdistrictId: body.role === "OFFICER" ? body.subdistrictId ?? null : null,
          passwordHash: hashPassword(body.password),
          isActive: true,
        },
      });
      return reply.status(201).send({ id: created.id, message: "สร้างบัญชีผู้ใช้งานเรียบร้อยแล้ว" });
    },
  );

  app.patch(
    "/api/v1/admin/users/:id",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) return reply.status(400).send({ error: "InvalidId" });
      const body = z
        .object({
          displayName: z.string().trim().min(1).optional(),
          role: z.enum(["ADMIN", "OFFICER"]).optional(),
          subdistrictId: z.coerce.number().int().positive().nullable().optional(),
          isActive: z.boolean().optional(),
          password: z.string().min(4).optional(),
        })
        .parse(req.body);

      await prisma.user.update({
        where: { id },
        data: {
          ...(body.displayName !== undefined ? { displayName: body.displayName } : {}),
          ...(body.role !== undefined ? { role: body.role } : {}),
          ...(body.subdistrictId !== undefined ? { subdistrictId: body.subdistrictId } : {}),
          ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
          ...(body.password ? { passwordHash: hashPassword(body.password) } : {}),
        },
      });
      return { id, message: "อัปเดตข้อมูลผู้ใช้งานเรียบร้อยแล้ว" };
    },
  );

  app.delete(
    "/api/v1/admin/users/:id",
    { preHandler: [requireAdmin] },
    async (req, reply) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) return reply.status(400).send({ error: "InvalidId" });
      if (id === req.adminUser!.sub) {
        return reply.status(400).send({ error: "SelfDelete", message: "ไม่สามารถลบบัญชีของตัวเองได้" });
      }
      await prisma.user.update({
        where: { id },
        data: { isActive: false },
      });
      return { id, message: "ปิดการใช้งานบัญชีผู้ใช้งานเรียบร้อยแล้ว" };
    },
  );
}
