import type { FastifyInstance } from "fastify";
import { prisma } from "../lib/prisma.js";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/api/v1/health", async (_req, reply) => {
    try {
      const [postgisRow] = await prisma.$queryRaw<Array<{ version: string }>>`
        SELECT PostGIS_Version() AS version
      `;

      const [waterSources, storageEntries, waterProblems, projects, subdistrictsWithGeom] =
        await Promise.all([
          prisma.waterSource.count({ where: { deletedAt: null } }),
          prisma.waterStorageEntry.count({ where: { deletedAt: null } }),
          prisma.waterProblem.count({ where: { deletedAt: null } }),
          prisma.project.count({ where: { deletedAt: null } }),
          prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*)::bigint AS count FROM subdistricts WHERE boundary_geom IS NOT NULL
          `,
        ]);

      return {
        status: "ok",
        version: "2.0.0",
        database: "postgresql",
        postgis: postgisRow?.version ?? "unknown",
        counts: {
          waterSources,
          storageEntries,
          waterProblems,
          projects,
          boundaries: Number(subdistrictsWithGeom[0]?.count ?? 0),
        },
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      app.log.error(error, "Health check failed");
      return reply.status(503).send({
        status: "error",
        message: error instanceof Error ? error.message : "Database unavailable",
      });
    }
  });
}
