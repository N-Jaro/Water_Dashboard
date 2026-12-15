import type { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import ExcelJS from "exceljs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";

const waterExportQuerySchema = z.object({
  province: z.string().trim().optional().default(""),
  district: z.string().trim().optional().default(""),
  subdistrict: z.string().trim().optional().default(""),
  type: z.string().trim().optional().default(""),
  search: z.string().trim().optional().default(""),
  format: z.enum(["xlsx", "csv"]).optional().default("xlsx"),
});

const projectExportQuerySchema = z.object({
  province: z.string().trim().optional().default(""),
  district: z.string().trim().optional().default(""),
  subdistrict: z.string().trim().optional().default(""),
  year: z.string().trim().optional().default(""),
  strategy: z.string().trim().optional().default(""),
  search: z.string().trim().optional().default(""),
  format: z.enum(["xlsx", "csv"]).optional().default("xlsx"),
});

function csvEscape(v: unknown): string {
  const s = String(v ?? "");
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function buildCsv(headers: string[], rows: Array<Array<unknown>>): Buffer {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(","));
  }
  // UTF-8 BOM so Excel opens Thai characters cleanly
  return Buffer.from("\uFEFF" + lines.join("\r\n"), "utf8");
}

function buildSubdistrictWhere(
  province: string,
  district: string,
  subdistrict: string,
): Prisma.SubdistrictWhereInput {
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

export async function exportRoutes(app: FastifyInstance) {
  // -------------------------------------------------------
  // GET /api/v1/export/water-sources (.xlsx or .csv)
  // -------------------------------------------------------
  app.get("/api/v1/export/water-sources", async (req, reply) => {
    const q = waterExportQuerySchema.parse(req.query);
    const andConditions: Prisma.WaterSourceWhereInput[] = [];
    if (q.type) {
      andConditions.push({
        OR: [
          { waterType: { nameTh: q.type } },
          { waterTypeRaw: { contains: q.type } },
        ],
      });
    }
    if (q.search) {
      andConditions.push({
        OR: [
          { waterName: { contains: q.search, mode: "insensitive" } },
          { villageNameRaw: { contains: q.search, mode: "insensitive" } },
          { sourceCode: { contains: q.search, mode: "insensitive" } },
          { subdistrict: { nameTh: { contains: q.search, mode: "insensitive" } } },
        ],
      });
    }

    const rows = await prisma.waterSource.findMany({
      where: {
        deletedAt: null,
        subdistrict: buildSubdistrictWhere(q.province, q.district, q.subdistrict),
        ...(andConditions.length > 0 ? { AND: andConditions } : {}),
      },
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

    const headers = [
      "ลำดับ",
      "ชื่อแหล่งน้ำ",
      "ประเภทแหล่งน้ำ",
      "จังหวัด",
      "อำเภอ",
      "ตำบล",
      "หมู่ที่",
      "หมู่บ้าน",
      "ความกว้าง (ม.)",
      "ความยาว (ม.)",
      "ความลึก (ม.)",
      "ปริมาตรเก็บกัก (ลบ.ม.)",
      "การใช้ประโยชน์",
      "ปัญหาที่พบ",
      "ละติจูด",
      "ลองจิจูด",
    ];

    const dataRows = rows.map((r, idx) => [
      idx + 1,
      r.waterName,
      r.waterType?.nameTh ?? r.waterTypeRaw ?? "",
      r.subdistrict.district.province.nameTh,
      r.subdistrict.district.nameTh,
      r.subdistrict.nameTh,
      r.village?.mooNo ?? r.mooNo ?? "",
      r.village?.nameTh ?? r.villageNameRaw ?? "",
      r.widthM ?? 0,
      r.lengthM ?? 0,
      r.depthM ?? 0,
      r.volumeM3 ?? 0,
      r.usage ?? "",
      r.problemText ?? "",
      r.lat ?? "",
      r.lng ?? "",
    ]);

    const dateTag = new Date().toISOString().slice(0, 10);

    if (q.format === "csv") {
      const buf = buildCsv(headers, dataRows);
      reply.header("Content-Type", "text/csv; charset=utf-8");
      reply.header(
        "Content-Disposition",
        `attachment; filename="water-sources-${dateTag}.csv"`,
      );
      return reply.send(buf);
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("แหล่งน้ำ");
    ws.addRow(headers);
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0B3954" },
    };
    headerRow.alignment = { vertical: "middle", horizontal: "center" };
    headerRow.height = 24;

    for (const row of dataRows) {
      ws.addRow(row);
    }

    ws.columns.forEach((col, i) => {
      col.width = i === 0 ? 8 : i === 1 || i === 13 ? 28 : 16;
    });

    const buffer = await wb.xlsx.writeBuffer();
    reply.header(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    reply.header(
      "Content-Disposition",
      `attachment; filename="water-sources-${dateTag}.xlsx"`,
    );
    return reply.send(Buffer.from(buffer));
  });

  // -------------------------------------------------------
  // GET /api/v1/export/projects (.xlsx or .csv)
  // -------------------------------------------------------
  app.get("/api/v1/export/projects", async (req, reply) => {
    const q = projectExportQuerySchema.parse(req.query);
    const parsedYear = q.year ? Number(q.year) : NaN;

    const rows = await prisma.project.findMany({
      where: {
        deletedAt: null,
        subdistrict: buildSubdistrictWhere(q.province, q.district, q.subdistrict),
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
                { villageNameRaw: { contains: q.search, mode: "insensitive" } },
                { responsibleAgency: { contains: q.search, mode: "insensitive" } },
              ],
            }
          : {}),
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
      orderBy: [{ budgetYear: "desc" }, { id: "asc" }],
    });

    const headers = [
      "ลำดับ",
      "ชื่อโครงการ",
      "รายละเอียดโครงการ",
      "ยุทธศาสตร์",
      "ปีงบประมาณ",
      "งบประมาณ (บาท)",
      "จังหวัด",
      "อำเภอ",
      "ตำบล",
      "หมู่ที่",
      "หมู่บ้าน",
      "แหล่งน้ำ",
      "ประโยชน์ที่ได้รับ",
      "หน่วยงานรับผิดชอบ",
      "หน่วยงานสนับสนุน",
      "ละติจูด",
      "ลองจิจูด",
    ];

    const dataRows = rows.map((p, idx) => [
      idx + 1,
      p.projectName,
      p.projectDetail ?? "",
      p.strategy?.nameTh ?? p.strategyRaw ?? "",
      p.budgetYear ?? "",
      Number(p.budgetAmount ?? 0),
      p.subdistrict.district.province.nameTh,
      p.subdistrict.district.nameTh,
      p.subdistrict.nameTh,
      p.villageNo ?? (p.village?.mooNo != null ? String(p.village.mooNo) : ""),
      p.village?.nameTh ?? p.villageNameRaw ?? "",
      p.waterSourceName ?? "",
      p.expectedBenefit ?? "",
      p.responsibleAgency ?? "",
      p.supportingAgency ?? "",
      p.lat ?? "",
      p.lng ?? "",
    ]);

    const dateTag = new Date().toISOString().slice(0, 10);

    if (q.format === "csv") {
      const buf = buildCsv(headers, dataRows);
      reply.header("Content-Type", "text/csv; charset=utf-8");
      reply.header(
        "Content-Disposition",
        `attachment; filename="project-bank-${dateTag}.csv"`,
      );
      return reply.send(buf);
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("ธนาคารโครงการ");
    ws.addRow(headers);
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0B3954" },
    };
    headerRow.alignment = { vertical: "middle", horizontal: "center" };
    headerRow.height = 24;

    for (const row of dataRows) {
      ws.addRow(row);
    }

    ws.columns.forEach((col, i) => {
      col.width = i === 0 ? 8 : i === 1 || i === 2 || i === 12 ? 32 : 16;
    });

    const buffer = await wb.xlsx.writeBuffer();
    reply.header(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    reply.header(
      "Content-Disposition",
      `attachment; filename="project-bank-${dateTag}.xlsx"`,
    );
    return reply.send(Buffer.from(buffer));
  });
}
