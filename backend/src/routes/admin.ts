import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import {
  requireAdmin,
  signToken,
  verifyPassword,
} from "../lib/auth.js";
import {
  ensureLocationHierarchy,
  ensureVillage,
  isValidThailandCoord,
  resolvePublicImageUrl,
  resolveStrategyId,
  resolveWaterTypeId,
  setPointGeometry,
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
    const user = await prisma.user.findUnique({ where: { username } });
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
      },
    };
  });

  app.get("/api/v1/auth/me", { preHandler: [requireAdmin] }, async (req) => {
    return { user: req.adminUser };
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
          issue: z.enum(["missing_gps", "failed_photo", "no_photo"]).optional().default("missing_gps"),
          page: z.coerce.number().int().min(1).optional().default(1),
          pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
        })
        .parse(req.query);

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
}
