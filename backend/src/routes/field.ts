import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../lib/auth.js";
import { isValidThailandCoord, resolvePublicImageUrl } from "../lib/geoHelper.js";

const MEDIA_DIR = process.env.MEDIA_DIR || "/data/media";

const submissionCreateSchema = z.object({
  entityType: z.enum(["WATER_SOURCE", "WATER_PROBLEM", "PROJECT"]),
  actionType: z.enum(["CREATE", "UPDATE"]).optional().default("CREATE"),
  targetRecordId: z.coerce.number().int().positive().nullable().optional(),
  subdistrictId: z.coerce.number().int().positive().optional(), // Only honored for ADMIN; OFFICER is strictly locked
  photoPath: z.string().trim().nullable().optional(),
  lat: z.coerce.number().nullable().optional(),
  lng: z.coerce.number().nullable().optional(),
  payload: z.record(z.unknown()),
});

const submissionUpdateSchema = z.object({
  photoPath: z.string().trim().nullable().optional(),
  lat: z.coerce.number().nullable().optional(),
  lng: z.coerce.number().nullable().optional(),
  payload: z.record(z.unknown()),
  note: z.string().trim().optional(),
});

function resolveScopedSubdistrictId(
  user: { role: string; subdistrictId: number | null },
  requestedId?: number,
): number | null {
  // OFFICER is ALWAYS strictly locked to their assigned subdistrictId
  if (user.role !== "ADMIN") {
    return user.subdistrictId;
  }
  return requestedId ?? user.subdistrictId ?? null;
}

export async function fieldRoutes(app: FastifyInstance) {
  // -------------------------------------------------------
  // GET /api/v1/field/context — Officer's locked Tambon, villages, boundary & lookups
  // -------------------------------------------------------
  app.get("/api/v1/field/context", { preHandler: [requireAuth] }, async (req, reply) => {
    const user = req.adminUser!;
    const reqSubId = Number((req.query as { subdistrictId?: string }).subdistrictId || 0) || undefined;
    let subdistrictId = resolveScopedSubdistrictId(user, reqSubId);

    // If ADMIN has no subdistrictId selected yet, default to the first subdistrict with data
    if (!subdistrictId && user.role === "ADMIN") {
      const firstSub = await prisma.subdistrict.findFirst({
        where: { waterSources: { some: { deletedAt: null } } },
        orderBy: { id: "asc" },
        select: { id: true },
      });
      subdistrictId = firstSub?.id ?? null;
    }

    if (!subdistrictId) {
      return reply.status(400).send({
        error: "NoAssignedTambon",
        message: "บัญชีนี้ยังไม่ได้รับการกำหนดตำบลรับผิดชอบ กรุณาติดต่อผู้ดูแลระบบ",
      });
    }

    const [
      sub,
      boundaryRows,
      villages,
      waterTypes,
      problemCategories,
      strategies,
      statusGroups,
    ] = await Promise.all([
      prisma.subdistrict.findUnique({
        where: { id: subdistrictId },
        include: { district: { include: { province: true } } },
      }),
      prisma.$queryRaw<Array<{ geojson: string | null }>>`
        SELECT ST_AsGeoJSON(boundary_geom) AS geojson
        FROM subdistricts
        WHERE id = ${subdistrictId}
      `,
      prisma.village.findMany({
        where: { subdistrictId },
        orderBy: { mooNo: "asc" },
        select: { id: true, mooNo: true, nameTh: true },
      }),
      prisma.waterType.findMany({
        where: { sortOrder: { lte: 20 } },
        orderBy: { sortOrder: "asc" },
        select: { id: true, nameTh: true, colorHex: true },
      }),
      prisma.problemCategory.findMany({
        where: { sortOrder: { lte: 20 } },
        orderBy: { sortOrder: "asc" },
        select: { id: true, nameTh: true },
      }),
      prisma.strategy.findMany({
        where: { strategyNo: { not: null } },
        orderBy: { strategyNo: "asc" },
        select: { id: true, strategyNo: true, nameTh: true },
      }),
      prisma.fieldSubmission.groupBy({
        by: ["status"],
        where: { subdistrictId },
        _count: { _all: true },
      }),
    ]);

    if (!sub) {
      return reply.status(404).send({ error: "SubdistrictNotFound", message: "ไม่พบข้อมูลตำบล" });
    }

    const counts: Record<string, number> = {
      PENDING_REVIEW: 0,
      NEEDS_REVISION: 0,
      APPROVED: 0,
      REJECTED: 0,
    };
    for (const g of statusGroups) {
      counts[g.status] = g._count._all;
    }

    const boundaryJson = boundaryRows[0]?.geojson ? JSON.parse(boundaryRows[0].geojson) : null;

    return {
      user: {
        id: user.sub,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        subdistrictId: user.subdistrictId,
      },
      tambon: {
        id: sub.id,
        subdistrict: sub.nameTh,
        district: sub.district.nameTh,
        province: sub.district.province.nameTh,
      },
      boundary: boundaryJson
        ? {
            type: "FeatureCollection",
            features: [{ type: "Feature", properties: { id: sub.id }, geometry: boundaryJson }],
          }
        : null,
      villages,
      waterTypes: waterTypes.map((w) => w.nameTh),
      problemCategories: problemCategories.map((p) => p.nameTh),
      strategies: strategies.map((s) => s.nameTh),
      counts,
    };
  });

  // -------------------------------------------------------
  // POST /api/v1/field/photos — Direct mobile photo upload
  // -------------------------------------------------------
  app.post("/api/v1/field/photos", { preHandler: [requireAuth] }, async (req, reply) => {
    const file = await req.file();
    if (!file) {
      return reply.status(400).send({ error: "NoFile", message: "กรุณาเลือกหรือถ่ายภาพ" });
    }

    const ext = path.extname(file.filename || ".jpg").toLowerCase();
    const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
    const fileName = `sub-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${safeExt}`;
    const targetDir = path.join(MEDIA_DIR, "submissions");
    fs.mkdirSync(targetDir, { recursive: true });

    const buf = await file.toBuffer();
    fs.writeFileSync(path.join(targetDir, fileName), buf);

    const relPath = `submissions/${fileName}`;
    return reply.status(201).send({
      photoPath: relPath,
      photoUrl: `/media/${relPath}`,
    });
  });

  // -------------------------------------------------------
  // GET /api/v1/field/submissions — Officer's Tambon submissions
  // -------------------------------------------------------
  app.get("/api/v1/field/submissions", { preHandler: [requireAuth] }, async (req, reply) => {
    const user = req.adminUser!;
    const q = z
      .object({
        status: z.string().trim().optional().default(""),
        subdistrictId: z.coerce.number().int().positive().optional(),
      })
      .parse(req.query);

    const subdistrictId = resolveScopedSubdistrictId(user, q.subdistrictId);
    if (!subdistrictId && user.role !== "ADMIN") {
      return reply.status(403).send({ error: "NoAssignedTambon", message: "ไม่มีสิทธิ์เข้าถึงข้อมูล" });
    }

    const rows = await prisma.fieldSubmission.findMany({
      where: {
        ...(subdistrictId ? { subdistrictId } : {}),
        ...(q.status ? { status: q.status } : {}),
      },
      include: {
        submittedBy: { select: { displayName: true, username: true } },
        reviewedBy: { select: { displayName: true } },
        subdistrict: {
          select: {
            nameTh: true,
            district: { select: { nameTh: true, province: { select: { nameTh: true } } } },
          },
        },
        reviews: {
          orderBy: { createdAt: "desc" },
          include: { reviewer: { select: { displayName: true, role: true } } },
        },
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 100,
    });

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
        reviewNote: r.reviewNote ?? "",
        submittedBy: r.submittedBy.displayName,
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
  });

  // -------------------------------------------------------
  // POST /api/v1/field/submissions — Submit new record or edit proposal for review
  // -------------------------------------------------------
  app.post("/api/v1/field/submissions", { preHandler: [requireAuth] }, async (req, reply) => {
    const user = req.adminUser!;
    const body = submissionCreateSchema.parse(req.body);

    const subdistrictId = resolveScopedSubdistrictId(user, body.subdistrictId);
    if (!subdistrictId) {
      return reply.status(400).send({
        error: "NoAssignedTambon",
        message: "ไม่พบตำบลรับผิดชอบสำหรับบันทึกข้อมูล",
      });
    }

    // If proposing an UPDATE, strictly verify targetRecordId belongs to this Tambon
    if (body.actionType === "UPDATE") {
      if (!body.targetRecordId) {
        return reply.status(400).send({ error: "MissingTarget", message: "กรุณาระบุรายการที่ต้องการแก้ไข" });
      }
      if (body.entityType === "WATER_SOURCE") {
        const target = await prisma.waterSource.findFirst({
          where: { id: body.targetRecordId, subdistrictId, deletedAt: null },
          select: { id: true },
        });
        if (!target) {
          return reply.status(403).send({ error: "Forbidden", message: "ไม่สามารถแก้ไขข้อมูลนอกตำบลที่รับผิดชอบได้" });
        }
      } else if (body.entityType === "WATER_PROBLEM") {
        const target = await prisma.waterProblem.findFirst({
          where: { id: body.targetRecordId, subdistrictId, deletedAt: null },
          select: { id: true },
        });
        if (!target) {
          return reply.status(403).send({ error: "Forbidden", message: "ไม่สามารถแก้ไขข้อมูลนอกตำบลที่รับผิดชอบได้" });
        }
      } else if (body.entityType === "PROJECT") {
        const target = await prisma.project.findFirst({
          where: { id: body.targetRecordId, subdistrictId, deletedAt: null },
          select: { id: true },
        });
        if (!target) {
          return reply.status(403).send({ error: "Forbidden", message: "ไม่สามารถแก้ไขข้อมูลนอกตำบลที่รับผิดชอบได้" });
        }
      }
    }

    const validCoord = isValidThailandCoord(body.lat ?? null, body.lng ?? null);

    const created = await prisma.fieldSubmission.create({
      data: {
        entityType: body.entityType,
        actionType: body.actionType,
        targetRecordId: body.targetRecordId ?? null,
        subdistrictId,
        submittedById: user.sub,
        status: "PENDING_REVIEW",
        payloadJson: body.payload as any,
        photoPath: body.photoPath || null,
        lat: validCoord ? (body.lat as number) : null,
        lng: validCoord ? (body.lng as number) : null,
        reviews: {
          create: {
            reviewerId: user.sub,
            action: "SUBMITTED",
            comment: body.actionType === "UPDATE" ? "ส่งคำขอแก้ไขข้อมูล" : "ส่งข้อมูลใหม่จากภาคสนาม",
          },
        },
      },
    });

    return reply.status(201).send({
      id: created.id,
      status: created.status,
      message: "ส่งข้อมูลให้ผู้ดูแลระบบตรวจสอบเรียบร้อยแล้ว",
    });
  });

  // -------------------------------------------------------
  // PATCH /api/v1/field/submissions/:id — Officer revises & resubmits sent-back entry
  // -------------------------------------------------------
  app.patch("/api/v1/field/submissions/:id", { preHandler: [requireAuth] }, async (req, reply) => {
    const user = req.adminUser!;
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.status(400).send({ error: "InvalidId" });
    }

    const existing = await prisma.fieldSubmission.findUnique({ where: { id } });
    if (!existing) {
      return reply.status(404).send({ error: "NotFound", message: "ไม่พบรายการส่งข้อมูล" });
    }

    // Strict Tambon isolation check
    if (user.role !== "ADMIN" && existing.subdistrictId !== user.subdistrictId) {
      return reply.status(403).send({ error: "Forbidden", message: "ไม่มีสิทธิ์แก้ไขข้อมูลของตำบลอื่น" });
    }

    if (!["NEEDS_REVISION", "PENDING_REVIEW"].includes(existing.status)) {
      return reply.status(400).send({
        error: "InvalidState",
        message: "ไม่สามารถแก้ไขรายการที่อนุมัติหรือปิดสถานะไปแล้วได้",
      });
    }

    const body = submissionUpdateSchema.parse(req.body);
    const nextLat = body.lat !== undefined ? body.lat : existing.lat;
    const nextLng = body.lng !== undefined ? body.lng : existing.lng;
    const validCoord = isValidThailandCoord(nextLat ?? null, nextLng ?? null);

    await prisma.fieldSubmission.update({
      where: { id },
      data: {
        status: "PENDING_REVIEW",
        payloadJson: body.payload as any,
        photoPath: body.photoPath !== undefined ? body.photoPath || null : existing.photoPath,
        lat: validCoord ? (nextLat as number) : null,
        lng: validCoord ? (nextLng as number) : null,
        reviewNote: null,
        reviews: {
          create: {
            reviewerId: user.sub,
            action: "RESUBMITTED",
            comment: body.note || "แก้ไขข้อมูลและส่งตรวจสอบใหม่อีกครั้ง",
          },
        },
      },
    });

    return { id, status: "PENDING_REVIEW", message: "ส่งข้อมูลที่แก้ไขกลับให้แอดมินตรวจเรียบร้อยแล้ว" };
  });

  // -------------------------------------------------------
  // GET /api/v1/field/published — Published records strictly inside Officer's Tambon
  // -------------------------------------------------------
  app.get("/api/v1/field/published", { preHandler: [requireAuth] }, async (req, reply) => {
    const user = req.adminUser!;
    const reqSubId = Number((req.query as { subdistrictId?: string }).subdistrictId || 0) || undefined;
    const subdistrictId = resolveScopedSubdistrictId(user, reqSubId);
    if (!subdistrictId) {
      return reply.status(403).send({ error: "NoAssignedTambon", message: "ไม่มีสิทธิ์เข้าถึงข้อมูล" });
    }

    const [waterSources, waterProblems, projects] = await Promise.all([
      prisma.waterSource.findMany({
        where: { subdistrictId, deletedAt: null },
        include: {
          waterType: { select: { nameTh: true } },
          village: { select: { mooNo: true, nameTh: true } },
        },
        orderBy: [{ mooNo: "asc" }, { id: "desc" }],
      }),
      prisma.waterProblem.findMany({
        where: { subdistrictId, deletedAt: null },
        include: {
          problemCategory: { select: { nameTh: true } },
          village: { select: { mooNo: true, nameTh: true } },
        },
        orderBy: [{ mooNo: "asc" }, { id: "desc" }],
      }),
      prisma.project.findMany({
        where: { subdistrictId, deletedAt: null },
        include: {
          strategy: { select: { nameTh: true } },
          village: { select: { mooNo: true, nameTh: true } },
        },
        orderBy: [{ budgetYear: "desc" }, { id: "desc" }],
      }),
    ]);

    return {
      waterSources: waterSources.map((w) => ({
        id: w.id,
        name: w.waterName,
        type: w.waterType?.nameTh ?? w.waterTypeRaw ?? "",
        mooNo: w.village?.mooNo ?? w.mooNo ?? null,
        village: w.village?.nameTh ?? w.villageNameRaw ?? "",
        width: w.widthM ?? 0,
        length: w.lengthM ?? 0,
        depth: w.depthM ?? 0,
        volume: w.volumeM3 ?? 0,
        usage: w.usage ?? "",
        usageDesc: w.usageDesc ?? "",
        problem: w.problemText ?? "",
        lat: w.lat,
        lng: w.lng,
        image: resolvePublicImageUrl(w.localImagePath, w.originalImageUrl, w.imageSyncStatus),
      })),
      waterProblems: waterProblems.map((p) => ({
        id: p.id,
        category: p.problemCategory?.nameTh ?? p.problemCategoryRaw,
        desc: p.problemAreaDesc ?? "",
        mooNo: p.village?.mooNo ?? p.mooNo ?? null,
        village: p.village?.nameTh ?? p.villageNameRaw ?? "",
        affectedHouseholds: p.affectedHouseholds ?? 0,
        affectedAreaRai: p.affectedAreaRai ?? 0,
        occurrencePeriod: p.occurrencePeriod ?? "",
        lat: p.lat,
        lng: p.lng,
      })),
      projects: projects.map((p) => ({
        id: p.id,
        projectName: p.projectName,
        projectDetail: p.projectDetail ?? "",
        strategy: p.strategy?.nameTh ?? p.strategyRaw ?? "",
        budgetYear: p.budgetYear ?? 0,
        budgetAmount: Number(p.budgetAmount ?? 0),
        expectedBenefit: p.expectedBenefit ?? "",
        responsibleAgency: p.responsibleAgency ?? "",
        supportingAgency: p.supportingAgency ?? "",
        villageNo: p.villageNo ?? (p.village?.mooNo != null ? String(p.village.mooNo) : ""),
        villageName: p.village?.nameTh ?? p.villageNameRaw ?? "",
        waterSourceName: p.waterSourceName ?? "",
        lat: p.lat,
        lng: p.lng,
      })),
    };
  });
}
