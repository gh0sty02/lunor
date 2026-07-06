import Fastify from "fastify";
import { type Db, type OpenDbResult, openDb } from "./db/index.js";

declare module "fastify" {
  interface FastifyInstance {
    db: Db;
    sqlite: OpenDbResult["sqlite"];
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

  app.get("/api/health", async () => ({ ok: true }));

  app.setNotFoundHandler((_req, reply) =>
    reply
      .status(404)
      .send({ error: { code: "NOT_FOUND", message: "Route not found" } }),
  );
  app.setErrorHandler((err, _req, reply) => {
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
