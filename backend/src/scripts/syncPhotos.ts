import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../lib/prisma.js";

const MEDIA_DIR = process.env.MEDIA_DIR || "/data/media";
const TARGET_SUBDIR = "water-sources";

function normalizeDownloadUrl(rawUrl: string): string {
  const driveMatch = rawUrl.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
  if (driveMatch) {
    return `https://drive.google.com/thumbnail?id=${driveMatch[1]}&sz=w1200`;
  }
  return rawUrl;
}

function guessExt(contentType: string | null): string {
  if (!contentType) return ".jpg";
  if (contentType.includes("png")) return ".png";
  if (contentType.includes("webp")) return ".webp";
  return ".jpg";
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url: string, maxRetries = 4): Promise<Response> {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(25000),
    });

    if (res.status !== 429 && res.status < 500) {
      return res;
    }

    attempt++;
    if (attempt > maxRetries) {
      return res;
    }

    const retryAfterSec = Number(res.headers.get("retry-after") || 0);
    const delayMs = retryAfterSec > 0 ? retryAfterSec * 1000 : 1500 * Math.pow(2, attempt - 1);
    await sleep(delayMs);
  }
}

async function downloadOne(item: {
  id: number;
  ec5Uuid: string | null;
  originalImageUrl: string | null;
}) {
  if (!item.originalImageUrl) return "SKIPPED";
  const url = normalizeDownloadUrl(item.originalImageUrl);
  const safeId = (item.ec5Uuid || `ws-${item.id}`).replace(/[^a-zA-Z0-9_-]/g, "_");

  try {
    const res = await fetchWithRetry(url);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }

    const contentType = res.headers.get("content-type");
    if (contentType && !contentType.startsWith("image/")) {
      throw new Error(`Unexpected content-type: ${contentType}`);
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 512) {
      throw new Error(`Image too small (${buf.length} bytes)`);
    }

    const ext = guessExt(contentType);
    const relPath = `${TARGET_SUBDIR}/${safeId}${ext}`;
    const fullPath = path.join(MEDIA_DIR, relPath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, buf);

    await prisma.waterSource.update({
      where: { id: item.id },
      data: {
        localImagePath: relPath,
        imageSyncStatus: "SYNCED",
      },
    });
    return "SYNCED";
  } catch (err) {
    console.warn(
      `⚠️  Failed photo for water_source #${item.id} (${safeId}): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    await prisma.waterSource.update({
      where: { id: item.id },
      data: { imageSyncStatus: "FAILED" },
    });
    return "FAILED";
  }
}

async function main() {
  const retryFailed = process.argv.includes("--retry-failed");
  const statuses = retryFailed ? ["PENDING", "FAILED"] : ["PENDING"];

  const items = await prisma.waterSource.findMany({
    where: {
      deletedAt: null,
      originalImageUrl: { not: null },
      imageSyncStatus: { in: statuses },
    },
    select: { id: true, ec5Uuid: true, originalImageUrl: true },
  });

  console.log(`📸 Syncing ${items.length} water source photo(s) to ${MEDIA_DIR}/${TARGET_SUBDIR}...`);

  let synced = 0;
  let failed = 0;
  const CONCURRENCY = 2;

  for (let i = 0; i < items.length; i += CONCURRENCY) {
    const chunk = items.slice(i, i + CONCURRENCY);
    const results = await Promise.all(chunk.map(downloadOne));
    for (const r of results) {
      if (r === "SYNCED") synced++;
      else if (r === "FAILED") failed++;
    }
    if (i + CONCURRENCY < items.length) {
      await sleep(400);
    }
  }

  console.log(`✅ Photo sync finished: synced=${synced}, failed=${failed}`);
}

main()
  .catch((err) => {
    console.error("❌ Photo sync failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
