import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { cleanThaiPlace, toFloat } from "../lib/geoHelper.js";

interface GeoJsonFeature {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: Record<string, unknown>;
}

interface GeoJsonCollection {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
}

async function main() {
  const inputArg = process.argv.find((a) => a.startsWith("--file="))?.split("=")[1];
  const seedDir = process.env.SEED_DIR || "/data/seed";
  const filePath = inputArg || path.join(seedDir, "tambon_boundary.geojson");

  if (!fs.existsSync(filePath)) {
    throw new Error(`Boundary GeoJSON file not found: ${filePath}`);
  }

  console.log(`🗺️  Reading GeoJSON boundaries from ${filePath}...`);
  const raw = fs.readFileSync(filePath, "utf8");
  const fileHash = crypto.createHash("sha256").update(raw).digest("hex");
  const geojson = JSON.parse(raw) as GeoJsonCollection;

  let imported = 0;
  let skipped = 0;

  for (const feature of geojson.features) {
    const props = feature.properties || {};
    const provTh = cleanThaiPlace(props.Prov_TH ?? props.PROV_NAMT ?? props.province);
    const amphoeTh = cleanThaiPlace(props.AMPHOE_TH ?? props.AMP_NAMT ?? props.district);
    const tambonTh = cleanThaiPlace(props.TAMBON_TH ?? props.TAM_NAMT ?? props.subdistrict);

    if (!provTh || !amphoeTh || !tambonTh || !feature.geometry) {
      skipped++;
      continue;
    }

    const provPcode = props.ADM1_PCODE ? String(props.ADM1_PCODE).trim() : null;
    const distPcode = props.ADM2_PCODE ? String(props.ADM2_PCODE).trim() : null;
    const subPcode = props.ADM3_PCODE ? String(props.ADM3_PCODE).trim() : null;

    const province = await prisma.province.upsert({
      where: { nameTh: provTh },
      update: {
        ...(provPcode ? { pcode: provPcode } : {}),
        ...(props.Prov_EN ? { nameEn: String(props.Prov_EN).trim() } : {}),
        ...(props["ภาค"] ? { region: String(props["ภาค"]).trim() } : {}),
        ...(props["เขต"] ? { zone: String(props["เขต"]).trim() } : {}),
      },
      create: {
        nameTh: provTh,
        pcode: provPcode,
        nameEn: props.Prov_EN ? String(props.Prov_EN).trim() : null,
        region: props["ภาค"] ? String(props["ภาค"]).trim() : null,
        zone: props["เขต"] ? String(props["เขต"]).trim() : null,
      },
    });

    const district = await prisma.district.upsert({
      where: { provinceId_nameTh: { provinceId: province.id, nameTh: amphoeTh } },
      update: {
        ...(distPcode ? { pcode: distPcode } : {}),
        ...(props.AMPHOE_EN ? { nameEn: String(props.AMPHOE_EN).trim() } : {}),
      },
      create: {
        provinceId: province.id,
        nameTh: amphoeTh,
        pcode: distPcode,
        nameEn: props.AMPHOE_EN ? String(props.AMPHOE_EN).trim() : null,
      },
    });

    const subdistrict = await prisma.subdistrict.upsert({
      where: { districtId_nameTh: { districtId: district.id, nameTh: tambonTh } },
      update: {
        ...(subPcode ? { pcode: subPcode } : {}),
        ...(props.TAMBON_EN ? { nameEn: String(props.TAMBON_EN).trim() } : {}),
        ...(toFloat(props.AREA_T) != null ? { areaSqkm: toFloat(props.AREA_T) } : {}),
      },
      create: {
        districtId: district.id,
        nameTh: tambonTh,
        pcode: subPcode,
        nameEn: props.TAMBON_EN ? String(props.TAMBON_EN).trim() : null,
        areaSqkm: toFloat(props.AREA_T),
      },
    });

    const geomJson = JSON.stringify(feature.geometry);
    await prisma.$executeRaw`
      UPDATE subdistricts
      SET boundary_geom = ST_Multi(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${geomJson}), 4326))),
          updated_at = NOW()
      WHERE id = ${subdistrict.id}
    `;

    imported++;
  }

  await prisma.importBatch.create({
    data: {
      sourceType: "BOUNDARY_GEOJSON",
      fileName: path.basename(filePath),
      fileHash,
      mode: "COMMIT",
      status: "SUCCESS",
      statsJson: { totalFeatures: geojson.features.length, imported, skipped },
    },
  });

  console.log(`✅ Imported ${imported} Tambon boundaries into PostGIS (skipped: ${skipped}).`);
}

main()
  .catch((err) => {
    console.error("❌ Boundary import failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
