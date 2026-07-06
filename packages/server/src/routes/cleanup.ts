import { realpathSync, rmSync } from "node:fs";
import { basename, sep } from "node:path";
import { DeleteDepsBody } from "@lunor/shared";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { uuidv7 } from "uuidv7";
import { dependencyFolders, repoEvents, repos } from "../db/schema.js";
import { isCleanupCandidate, staleDays } from "../services/classification.js";
import { DEP_TYPES, dirSize } from "../services/disk.js";
import { assertRepoActionable } from "../services/guard.js";
import { repoToDto } from "./repos.js";

const now = () => new Date().toISOString();
const DEP_SET = new Set<string>(DEP_TYPES);

export async function cleanupRoutes(app: FastifyInstance) {
  app.get("/api/cleanup/summary", async () => {
    const all = app.db
      .select()
      .from(repos)
      .where(isNotNull(repos.scanFolderId))
      .all();
    return {
      totalSizeBytes: all.reduce((sum, repo) => sum + (repo.sizeBytes ?? 0), 0),
      totalDepsBytes: all.reduce(
        (sum, repo) => sum + (repo.depsSizeBytes ?? 0),
        0,
      ),
      candidateCount: all.filter((repo) => isCleanupCandidate(repo)).length,
    };
  });

  app.get("/api/cleanup/candidates", async () => {
    const all = app.db
      .select()
      .from(repos)
      .where(isNotNull(repos.scanFolderId))
      .all();
    return all
      .filter((repo) => repo.isMissing === 0 && isCleanupCandidate(repo))
      .map((repo) => ({
        repo: repoToDto(repo),
        staleDays: staleDays(repo),
        depFolders: app.db
          .select()
          .from(dependencyFolders)
          .where(eq(dependencyFolders.repoId, repo.id))
          .all(),
      }))
      .sort(
        (a, b) =>
          b.staleDays * (b.repo.depsSizeBytes ?? 0) -
          a.staleDays * (a.repo.depsSizeBytes ?? 0),
      );
  });

  app.get("/api/repos/:id/dep-folders", async (req) => {
    const { id } = req.params as { id: string };
    assertRepoActionable(app, id);
    return app.db
      .select()
      .from(dependencyFolders)
      .where(eq(dependencyFolders.repoId, id))
      .all();
  });

  app.post("/api/repos/:id/delete-deps", async (req) => {
    const { id } = req.params as { id: string };
    const body = DeleteDepsBody.parse(req.body);
    const { realPath } = assertRepoActionable(app, id);

    const rows = app.db
      .select()
      .from(dependencyFolders)
      .where(
        and(
          eq(dependencyFolders.repoId, id),
          inArray(dependencyFolders.id, body.folderIds),
        ),
      )
      .all();
    const foundIds = new Set(rows.map((row) => row.id));
    const failed = body.folderIds
      .filter((folderId) => !foundIds.has(folderId))
      .map((folderId) => ({
        id: folderId,
        reason: "Not a dependency folder of this repository",
      }));

    let freedBytes = 0;
    for (const row of rows) {
      let real: string;
      try {
        real = realpathSync(row.path);
      } catch {
        failed.push({ id: row.id, reason: "Folder no longer exists" });
        app.db
          .delete(dependencyFolders)
          .where(eq(dependencyFolders.id, row.id))
          .run();
        continue;
      }

      const inside = real.startsWith(realPath + sep);
      const safeName = DEP_SET.has(row.type) && basename(real) === row.type;
      if (!inside || !safeName) {
        failed.push({ id: row.id, reason: "Failed safety validation" });
        continue;
      }

      rmSync(real, { recursive: true, force: true });
      freedBytes += row.sizeBytes ?? 0;
      app.db
        .delete(dependencyFolders)
        .where(eq(dependencyFolders.id, row.id))
        .run();
    }

    const remaining = app.db
      .select()
      .from(dependencyFolders)
      .where(eq(dependencyFolders.repoId, id))
      .all();
    const totalSize = await dirSize(realPath);
    app.db
      .update(repos)
      .set({
        depsSizeBytes: remaining.reduce(
          (sum, row) => sum + (row.sizeBytes ?? 0),
          0,
        ),
        sizeBytes: totalSize,
        updatedAt: now(),
      })
      .where(eq(repos.id, id))
      .run();
    app.db
      .insert(repoEvents)
      .values({
        id: uuidv7(),
        repoId: id,
        eventType: "deps_deleted",
        metadataJson: JSON.stringify({ freedBytes, failed: failed.length }),
        createdAt: now(),
      })
      .run();

    return { freedBytes, failed };
  });
}
