import "dotenv/config";
import { prisma } from "../lib/prisma.js";

async function main() {
  const subdistricts = await prisma.subdistrict.findMany({
    where: {
      OR: [
        { waterSources: { some: { deletedAt: null } } },
        { storageEntries: { some: { deletedAt: null } } },
        { waterProblems: { some: { deletedAt: null } } },
        { projects: { some: { deletedAt: null } } },
      ],
    },
    include: {
      district: { include: { province: true } },
    },
    orderBy: [{ district: { province: { nameTh: "asc" } } }, { nameTh: "asc" }],
  });

  console.log("\n📊 WATER DASHBOARD v2 — DATA PARITY SUMMARY");
  console.log("==========================================================================");

  for (const s of subdistricts) {
    const [wsCount, wsSyncedPhotos, storageAgg, problemCount, projAgg, boundaryCheck] =
      await Promise.all([
        prisma.waterSource.count({ where: { subdistrictId: s.id, deletedAt: null } }),
        prisma.waterSource.count({
          where: { subdistrictId: s.id, deletedAt: null, imageSyncStatus: "SYNCED" },
        }),
        prisma.waterStorageEntry.aggregate({
          where: { subdistrictId: s.id, deletedAt: null },
          _count: { id: true },
          _sum: { storageVolumeM3: true },
        }),
        prisma.waterProblem.count({ where: { subdistrictId: s.id, deletedAt: null } }),
        prisma.project.aggregate({
          where: { subdistrictId: s.id, deletedAt: null },
          _count: { id: true },
          _sum: { budgetAmount: true },
        }),
        prisma.$queryRaw<Array<{ has_geom: boolean }>>`
          SELECT (boundary_geom IS NOT NULL) AS has_geom FROM subdistricts WHERE id = ${s.id}
        `,
      ]);

    const label = `จ.${s.district.province.nameTh} / อ.${s.district.nameTh} / ต.${s.nameTh}`;
    console.log(
      `${label}\n` +
        `  WaterSources: ${wsCount} (Photos synced locally: ${wsSyncedPhotos})\n` +
        `  StorageEntries: ${storageAgg._count.id} | Total Storage: ${(storageAgg._sum.storageVolumeM3 ?? 0).toLocaleString()} m3\n` +
        `  Problems (CK002): ${problemCount} | Projects: ${projAgg._count.id} (Budget: ${Number(projAgg._sum.budgetAmount ?? 0).toLocaleString()} THB)\n` +
        `  PostGIS Boundary: ${boundaryCheck[0]?.has_geom ? "YES" : "MISSING"}`,
    );
  }
  console.log("==========================================================================\n");
}

main()
  .catch((err) => {
    console.error("❌ Parity check failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
