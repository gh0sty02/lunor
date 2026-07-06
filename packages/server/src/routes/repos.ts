import { existsSync } from "node:fs";
import { UpdateRepoBody } from "@lunor/shared";
import { eq, isNotNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { uuidv7 } from "uuidv7";
import { ApiError } from "../app.js";
import { dependencyFolders, repoEvents, repos } from "../db/schema.js";
import { activityOf, isCleanupCandidate } from "../services/classification.js";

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

const FILTERS = [
  "all",
  "pinned",
  "recently-opened",
  "recently-modified",
  "stale",
  "heavy",
  "cleanup-candidates",
  "archived",
  "no-remote",
  "dirty",
  "missing",
] as const;

const SORTS = [
  "recently-modified",
  "recently-opened",
  "size",
  "deps-size",
  "name",
  "least-recently-opened",
  "most-opened",
] as const;

function queryMatchesLike(query: string) {
  return /["'*():]/.test(query);
}

export async function repoRoutes(app: FastifyInstance) {
  app.get("/api/repos", async (req) => {
    const {
      q,
      filter = "all",
      sort = "recently-modified",
      folder,
    } = req.query as {
      q?: string;
      filter?: string;
      sort?: string;
      folder?: string;
    };
    if (!FILTERS.includes(filter as (typeof FILTERS)[number])) {
      throw new ApiError(400, "VALIDATION", `Unknown filter: ${filter}`);
    }
    if (!SORTS.includes(sort as (typeof SORTS)[number])) {
      throw new ApiError(400, "VALIDATION", `Unknown sort: ${sort}`);
    }

    let rows = app.db
      .select()
      .from(repos)
      .where(isNotNull(repos.scanFolderId))
      .all();

    if (q?.trim()) {
      if (queryMatchesLike(q)) {
        const like = `%${q.toLowerCase()}%`;
        rows = rows.filter(
          (row) =>
            row.name.toLowerCase().includes(q.toLowerCase()) ||
            row.path.toLowerCase().includes(q.toLowerCase()) ||
            (row.note?.toLowerCase().includes(q.toLowerCase()) ?? false),
        );
      } else {
        const safe = q.replace(/['"*()]/g, " ").trim();
        if (safe) {
          const ids = new Set(
            (
              app.sqlite
                .prepare(
                  "SELECT r.id FROM repos_fts f JOIN repos r ON r.rowid = f.rowid WHERE repos_fts MATCH ?",
                )
                .all(
                  safe
                    .split(/\s+/)
                    .map((token) => `${token}*`)
                    .join(" "),
                ) as Array<{
                id: string;
              }>
            ).map((row) => row.id),
          );
          rows = rows.filter((row) => ids.has(row.id));
        }
      }
    }

    if (folder) {
      const folderIds = folder.split(",").filter(Boolean);
      rows = rows.filter(
        (row) =>
          row.scanFolderId !== null && folderIds.includes(row.scanFolderId),
      );
    }

    const DAY = 86_400_000;
    const recent = (iso: string | null) =>
      iso !== null && Date.now() - Date.parse(iso) <= 14 * DAY;
    const byFilter: Record<
      (typeof FILTERS)[number],
      (row: (typeof rows)[number]) => boolean
    > = {
      all: (row) => row.isArchived === 0,
      pinned: (row) => row.isPinned === 1 && row.isArchived === 0,
      "recently-opened": (row) =>
        recent(row.lastOpenedAt) && row.isArchived === 0,
      "recently-modified": (row) =>
        recent(row.lastModifiedAt) && row.isArchived === 0,
      stale: (row) => activityOf(row) === "stale" && row.isArchived === 0,
      heavy: (row) => (row.sizeBytes ?? 0) > 1e9 && row.isArchived === 0,
      "cleanup-candidates": (row) =>
        isCleanupCandidate(row) && row.isArchived === 0,
      archived: (row) => row.isArchived === 1,
      "no-remote": (row) => row.remoteUrl === null && row.isArchived === 0,
      dirty: (row) => row.gitStatus === "dirty" && row.isArchived === 0,
      missing: (row) => row.isMissing === 1,
    };
    const activeFilter = filter as (typeof FILTERS)[number];
    rows = rows.filter(byFilter[activeFilter]);

    const ts = (iso: string | null) => (iso ? Date.parse(iso) : 0);
    const bySort: Record<
      (typeof SORTS)[number],
      (a: (typeof rows)[number], b: (typeof rows)[number]) => number
    > = {
      "recently-modified": (a, b) =>
        ts(b.lastModifiedAt) - ts(a.lastModifiedAt),
      "recently-opened": (a, b) => ts(b.lastOpenedAt) - ts(a.lastOpenedAt),
      size: (a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0),
      "deps-size": (a, b) => (b.depsSizeBytes ?? 0) - (a.depsSizeBytes ?? 0),
      name: (a, b) => a.name.localeCompare(b.name),
      "least-recently-opened": (a, b) =>
        ts(a.lastOpenedAt) - ts(b.lastOpenedAt),
      "most-opened": (a, b) => b.openCount - a.openCount,
    };

    const activeSort = sort as (typeof SORTS)[number];
    return rows.sort(bySort[activeSort]).map(repoToDto);
  });

  app.patch("/api/repos/:id", async (req) => {
    const { id } = req.params as { id: string };
    const body = UpdateRepoBody.parse(req.body);
    const row = app.db.select().from(repos).where(eq(repos.id, id)).get();
    if (!row) throw new ApiError(404, "NOT_FOUND", "Repository not found");

    const updatedAt = new Date().toISOString();
    const set: Record<string, unknown> = { updatedAt };
    if (body.note !== undefined) set.note = body.note;
    if (body.isPinned !== undefined) set.isPinned = body.isPinned ? 1 : 0;
    if (body.isArchived !== undefined) {
      set.isArchived = body.isArchived ? 1 : 0;
      app.db
        .insert(repoEvents)
        .values({
          id: uuidv7(),
          repoId: id,
          eventType: body.isArchived ? "repo_archived" : "repo_unarchived",
          metadataJson: null,
          createdAt: updatedAt,
        })
        .run();
    }

    app.db.update(repos).set(set).where(eq(repos.id, id)).run();
    const updated = app.db.select().from(repos).where(eq(repos.id, id)).get();
    if (!updated) throw new ApiError(404, "NOT_FOUND", "Repository not found");
    return repoToDto(updated);
  });

  app.delete("/api/repos/:id/index", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = app.db.select().from(repos).where(eq(repos.id, id)).get();
    if (!row) throw new ApiError(404, "NOT_FOUND", "Repository not found");
    if (existsSync(row.path)) {
      throw new ApiError(
        409,
        "STILL_EXISTS",
        "Repository still exists on disk",
        "Use a rescan instead; index removal is only for vanished repos",
      );
    }
    app.db
      .delete(dependencyFolders)
      .where(eq(dependencyFolders.repoId, id))
      .run();
    app.db.delete(repoEvents).where(eq(repoEvents.repoId, id)).run();
    app.db.delete(repos).where(eq(repos.id, id)).run();
    return reply.status(204).send();
  });

  app.get("/api/repos/:id/events", async (req) => {
    const { id } = req.params as { id: string };
    const row = app.db.select().from(repos).where(eq(repos.id, id)).get();
    if (!row) throw new ApiError(404, "NOT_FOUND", "Repository not found");
    return app.db
      .select()
      .from(repoEvents)
      .where(eq(repoEvents.repoId, id))
      .all()
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 10);
  });
}
