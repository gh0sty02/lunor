import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { ApiError } from "../app.js";
import { scanFolders } from "../db/schema.js";

export async function scanRoutes(app: FastifyInstance) {
  app.post("/api/scan-folders/scan-all", async (_req, reply) => {
    app.scanQueue.enqueue("all");
    return reply.status(202).send(app.scanQueue.status());
  });
  app.post("/api/scan-folders/:id/scan", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!app.db.select().from(scanFolders).where(eq(scanFolders.id, id)).get())
      throw new ApiError(404, "NOT_FOUND", "Scan folder not found");
    app.scanQueue.enqueue([id]);
    return reply.status(202).send(app.scanQueue.status());
  });
  app.get("/api/scans/current", async () => app.scanQueue.status());
  app.post("/api/scans/cancel", async (_req, reply) => {
    app.scanQueue.cancel();
    return reply.status(202).send(app.scanQueue.status());
  });
}
