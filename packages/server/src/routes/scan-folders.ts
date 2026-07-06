import { realpathSync, statSync } from "node:fs";
import { CreateScanFolderBody, UpdateScanFolderBody } from "@lunor/shared";
import { count, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { uuidv7 } from "uuidv7";
import { ApiError } from "../app.js";
import { repos, scanFolders } from "../db/schema.js";

const now = () => new Date().toISOString();

function toDto(row: typeof scanFolders.$inferSelect, repoCount: number) {
  return {
    id: row.id,
    path: row.path,
    isEnabled: row.isEnabled === 1,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    lastScannedAt: row.lastScannedAt ?? null,
    repoCount,
  };
}

export async function scanFolderRoutes(app: FastifyInstance) {
  app.get("/api/scan-folders", async () => {
    const rows = app.db.select().from(scanFolders).all();
    return rows.map((r) => {
      const [c] = app.db
        .select({ n: count() })
        .from(repos)
        .where(eq(repos.scanFolderId, r.id))
        .all();
      return toDto(r, c?.n ?? 0);
    });
  });

  app.post("/api/scan-folders", async (req, reply) => {
    const body = CreateScanFolderBody.parse(req.body);
    let real: string;
    try {
      real = realpathSync(body.path);
      if (!statSync(real).isDirectory()) throw new Error();
    } catch {
      throw new ApiError(
        400,
        "NOT_A_DIRECTORY",
        `Not a readable directory: ${body.path}`,
      );
    }
    const existing = app.db
      .select()
      .from(scanFolders)
      .where(eq(scanFolders.path, real))
      .all();
    if (existing.length > 0)
      throw new ApiError(409, "DUPLICATE", "Folder already added");
    const row = {
      id: uuidv7(),
      path: real,
      isEnabled: 1,
      createdAt: now(),
      updatedAt: now(),
      lastScannedAt: null,
    };
    app.db.insert(scanFolders).values(row).run();
    return reply.status(201).send(toDto(row, 0));
  });

  app.patch("/api/scan-folders/:id", async (req) => {
    const { id } = req.params as { id: string };
    const body = UpdateScanFolderBody.parse(req.body);
    const row = app.db
      .select()
      .from(scanFolders)
      .where(eq(scanFolders.id, id))
      .get();
    if (!row) throw new ApiError(404, "NOT_FOUND", "Scan folder not found");
    if (body.isEnabled !== undefined)
      app.db
        .update(scanFolders)
        .set({ isEnabled: body.isEnabled ? 1 : 0, updatedAt: now() })
        .where(eq(scanFolders.id, id))
        .run();
    const updated = app.db
      .select()
      .from(scanFolders)
      .where(eq(scanFolders.id, id))
      .get();
    if (!updated) throw new ApiError(404, "NOT_FOUND", "Scan folder not found");
    const [c] = app.db
      .select({ n: count() })
      .from(repos)
      .where(eq(repos.scanFolderId, id))
      .all();
    return toDto(updated, c?.n ?? 0);
  });

  app.delete("/api/scan-folders/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = app.db
      .select()
      .from(scanFolders)
      .where(eq(scanFolders.id, id))
      .get();
    if (!row) throw new ApiError(404, "NOT_FOUND", "Scan folder not found");
    app.db
      .update(repos)
      .set({ scanFolderId: null })
      .where(eq(repos.scanFolderId, id))
      .run();
    app.db.delete(scanFolders).where(eq(scanFolders.id, id)).run();
    return reply.status(204).send();
  });
}
