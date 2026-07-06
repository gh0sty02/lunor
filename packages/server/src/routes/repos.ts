import { isNotNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { repos } from "../db/schema.js";

export function repoToDto(r: typeof repos.$inferSelect) {
  return {
    id: r.id,
    name: r.name,
    path: r.path,
    scanFolderId: r.scanFolderId,
    remoteUrl: r.remoteUrl,
    currentBranch: r.currentBranch,
    gitStatus: r.gitStatus as "clean" | "dirty" | "unknown",
    lastModifiedAt: r.lastModifiedAt,
    lastOpenedAt: r.lastOpenedAt,
    openCount: r.openCount,
    sizeBytes: r.sizeBytes,
    depsSizeBytes: r.depsSizeBytes,
    note: r.note,
    stackMarkers: JSON.parse(r.stackMarkers) as string[],
    isPinned: r.isPinned === 1,
    isArchived: r.isArchived === 1,
    isMissing: r.isMissing === 1,
  };
}

export async function repoRoutes(app: FastifyInstance) {
  app.get("/api/repos", async () =>
    app.db
      .select()
      .from(repos)
      .where(isNotNull(repos.scanFolderId))
      .all()
      .map(repoToDto),
  );
}
