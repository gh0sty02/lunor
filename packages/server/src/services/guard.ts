import { realpathSync, statSync } from "node:fs";
import { sep } from "node:path";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { ApiError } from "../app.js";
import { repos, scanFolders } from "../db/schema.js";

export function assertRepoActionable(app: FastifyInstance, repoId: string) {
  const repo = app.db.select().from(repos).where(eq(repos.id, repoId)).get();
  if (!repo) throw new ApiError(404, "NOT_FOUND", "Repository not found");
  if (!repo.scanFolderId) {
    throw new ApiError(
      409,
      "OUT_OF_SCOPE",
      "Repository is not under any scan folder",
    );
  }

  const folder = app.db
    .select()
    .from(scanFolders)
    .where(eq(scanFolders.id, repo.scanFolderId))
    .get();
  if (!folder) {
    throw new ApiError(
      409,
      "OUT_OF_SCOPE",
      "Owning scan folder no longer exists",
    );
  }
  if (folder.isEnabled !== 1) {
    throw new ApiError(
      409,
      "FOLDER_DISABLED",
      "Owning scan folder is disabled",
      "Re-enable it in folder management",
    );
  }

  let realPath: string;
  try {
    realPath = realpathSync(repo.path);
    if (!statSync(realPath).isDirectory()) throw new Error();
  } catch {
    throw new ApiError(
      409,
      "REPO_MISSING",
      "Repository directory no longer exists on disk",
      "Rescan to update the index",
    );
  }

  if (realPath !== folder.path && !realPath.startsWith(folder.path + sep)) {
    throw new ApiError(
      403,
      "OUT_OF_SCOPE",
      "Repository path escapes its scan folder",
    );
  }

  return { repo, realPath };
}
