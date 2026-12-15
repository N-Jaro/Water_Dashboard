import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { ZodError } from "zod";
import { prisma } from "./lib/prisma.js";
import { ensureDefaultAdmin } from "./lib/auth.js";
import { healthRoutes } from "./routes/health.js";
import { dashboardRoutes } from "./routes/dashboard.js";
import { projectRoutes } from "./routes/projects.js";
import { tambonRoutes } from "./routes/tambons.js";
import { exportRoutes } from "./routes/export.js";
import { adminRoutes } from "./routes/admin.js";
import { fieldRoutes } from "./routes/field.js";

const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST ?? "0.0.0.0";

const app = Fastify({
  logger: {
    level: process.env.NODE_ENV === "production" ? "info" : "debug",
  },
});

await app.register(cors, {
  origin: true,
});

await app.register(multipart, {
  limits: {
    fileSize: 45 * 1024 * 1024, // 45 MB for CK workbooks & high-res photos
  },
});

app.setErrorHandler((error, _request, reply) => {
  if (error instanceof ZodError) {
    return reply.status(400).send({
      error: "Validation Error",
      details: error.flatten(),
    });
  }
  app.log.error(error);
  return reply.status(500).send({
    error: "Internal Server Error",
    message:
      process.env.NODE_ENV === "production"
        ? "Unexpected server error"
        : error instanceof Error
          ? error.message
          : String(error),
  });
});

await app.register(healthRoutes);
await app.register(dashboardRoutes);
await app.register(projectRoutes);
await app.register(tambonRoutes);
await app.register(exportRoutes);
await app.register(adminRoutes);
await app.register(fieldRoutes);

await ensureDefaultAdmin();

const shutdown = async () => {
  app.log.info("Shutting down API server...");
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

try {
  await app.listen({ port: PORT, host: HOST });
  app.log.info(`Water Dashboard API v2 listening on http://${HOST}:${PORT}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
