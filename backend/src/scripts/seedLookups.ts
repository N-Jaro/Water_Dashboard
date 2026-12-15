import "dotenv/config";
import { prisma } from "../lib/prisma.js";

export const STANDARD_WATER_TYPES = [
  { nameTh: "บ่อน้ำตื้น/บ่อตอก/บ่อวง", defaultCkForm: "CK006", sortOrder: 1, colorHex: "#023e8a" },
  { nameTh: "บ่อบาดาล/บ่อโยก", defaultCkForm: "CK006", sortOrder: 2, colorHex: "#0077b6" },
  { nameTh: "หนอง/บึง/กุด", defaultCkForm: "CK004", sortOrder: 3, colorHex: "#0096c7" },
  { nameTh: "อ่างเก็บน้ำ", defaultCkForm: "CK004", sortOrder: 4, colorHex: "#00b4d8" },
  { nameTh: "เขื่อน", defaultCkForm: "CK004", sortOrder: 5, colorHex: "#e9d8a6" },
  { nameTh: "อาคารชลศาสตร์", defaultCkForm: "CK005", sortOrder: 6, colorHex: "#ee9b00" },
  { nameTh: "สระน้ำ/บ่อน้ำ/แก้มลิง (มนุษย์สร้าง)", defaultCkForm: "CK004", sortOrder: 7, colorHex: "#ca6702" },
  { nameTh: "พรุ/ทะเลสาบ/บ่อน้ำ", defaultCkForm: "CK004", sortOrder: 8, colorHex: "#bb3e03" },
  { nameTh: "ลำห้วย/คลอง/ลำประโดง/ลำธาร/แม่น้ำ/เหมืองดิน", defaultCkForm: "CK003", sortOrder: 9, colorHex: "#ae2012" },
  { nameTh: "ระบบประปาหมู่บ้าน", defaultCkForm: "CK007", sortOrder: 10, colorHex: "#6a994e" },
];

export const STANDARD_PROBLEM_CATEGORIES = [
  { nameTh: "น้ำอุปโภคบริโภค", sortOrder: 1, colorHex: "#0000FF" },
  { nameTh: "น้ำเพื่อการผลิต", sortOrder: 2, colorHex: "#228B22" },
  { nameTh: "น้ำท่วม", sortOrder: 3, colorHex: "#FE0000" },
  { nameTh: "น้ำเสีย", sortOrder: 4, colorHex: "#FFD700" },
];

export const STANDARD_STRATEGIES = [
  { strategyNo: 1, nameTh: "ยุทธศาสตร์ที่ 1 การจัดการน้ำอุปโภคบริโภค", colorHex: "#4D96FF" },
  { strategyNo: 2, nameTh: "ยุทธศาสตร์ที่ 2 การสร้างความมั่นคงของน้ำภาคการผลิต", colorHex: "#dc2626" },
  { strategyNo: 3, nameTh: "ยุทธศาสตร์ที่ 3 การจัดการน้ำท่วมและอุทกภัย", colorHex: "#FFD93D" },
  { strategyNo: 4, nameTh: "ยุทธศาสตร์ที่ 4 การจัดการคุณภาพน้ำและอนุรักษ์ทรัพยากรน้ำ", colorHex: "#16a34a" },
  { strategyNo: 5, nameTh: "ยุทธศาสตร์ที่ 5 การอนุรักษ์ฟื้นฟูสภาพป่าต้นน้ำที่เสื่อมโทรมและป้องกันการพังทลายของดิน", colorHex: "#FF922B" },
];

export async function seedLookups() {
  for (const wt of STANDARD_WATER_TYPES) {
    await prisma.waterType.upsert({
      where: { nameTh: wt.nameTh },
      update: { defaultCkForm: wt.defaultCkForm, sortOrder: wt.sortOrder, colorHex: wt.colorHex },
      create: wt,
    });
  }

  for (const pc of STANDARD_PROBLEM_CATEGORIES) {
    await prisma.problemCategory.upsert({
      where: { nameTh: pc.nameTh },
      update: { sortOrder: pc.sortOrder, colorHex: pc.colorHex },
      create: pc,
    });
  }

  for (const st of STANDARD_STRATEGIES) {
    await prisma.strategy.upsert({
      where: { strategyNo: st.strategyNo },
      update: { colorHex: st.colorHex },
      create: st,
    });
  }

  console.log("✅ Seeded standard lookups (water_types, problem_categories, strategies).");
}

const isDirectRun = process.argv[1]?.endsWith("seedLookups.ts") || process.argv[1]?.endsWith("seedLookups.js");
if (isDirectRun) {
  seedLookups()
    .catch((err) => {
      console.error("❌ Failed to seed lookups:", err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
