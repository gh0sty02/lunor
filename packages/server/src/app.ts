import Fastify from "fastify";
import { ZodError } from "zod";
import { type Db, type OpenDbResult, openDb } from "./db/index.js";
import { actionRoutes } from "./routes/actions.js";
import { browseRoutes } from "./routes/browse.js";
import { cleanupRoutes } from "./routes/cleanup.js";
import { repoRoutes } from "./routes/repos.js";
import { scanFolderRoutes } from "./routes/scan-folders.js";
import { scanRoutes } from "./routes/scans.js";
import { getSettings } from "./routes/settings.js";
import { settingsRoutes } from "./routes/settings.js";
import { ScanQueue } from "./services/scan-queue.js";

declare module "fastify" {
  interface FastifyInstance {
    db: Db;
    sqlite: OpenDbResult["sqlite"];
    scanQueue: ScanQueue;
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public hint?: string,
  ) {
    super(message);
  }
}

export function buildApp(opts: { dbPath: string }) {
  const app = Fastify({ logger: false });
  const { db, sqlite } = openDb(opts.dbPath);
  app.decorate("db", db);
  app.decorate("sqlite", sqlite);
  app.decorate("scanQueue", new ScanQueue(db, () => getSettings(app)));

  app.get("/api/health", async () => ({ ok: true }));
  app.register(scanFolderRoutes);
  app.register(scanRoutes);
  app.register(repoRoutes);
  app.register(settingsRoutes);
  app.register(actionRoutes);
  app.register(cleanupRoutes);
  app.register(browseRoutes);

  app.setNotFoundHandler((_req, reply) =>
    reply
      .status(404)
      .send({ error: { code: "NOT_FOUND", message: "Route not found" } }),
  );
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError)
      return reply.status(400).send({
        error: {
          code: "VALIDATION",
          message: err.issues[0]?.message ?? "Invalid body",
        },
      });
    if (err instanceof ApiError)
      return reply.status(err.status).send({
        error: { code: err.code, message: err.message, hint: err.hint },
      });
    const validationError = err as { validation?: unknown; message?: string };
    if (validationError.validation)
      return reply.status(400).send({
        error: {
          code: "VALIDATION",
          message: validationError.message ?? "Validation error",
        },
      });
    return reply
      .status(500)
      .send({ error: { code: "INTERNAL", message: "Internal error" } });
  });
  return app;
}
