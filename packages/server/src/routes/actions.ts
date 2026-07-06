import { eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { uuidv7 } from "uuidv7";
import { ApiError } from "../app.js";
import { repoEvents, repos } from "../db/schema.js";
import { assertRepoActionable } from "../services/guard.js";
import { LaunchError, launch } from "../services/launcher.js";
import { getSettings } from "./settings.js";

const now = () => new Date().toISOString();

function trackOpen(app: FastifyInstance, repoId: string, eventType: string) {
  const openedAt = now();

  app.db
    .insert(repoEvents)
    .values({
      id: uuidv7(),
      repoId,
      eventType,
      metadataJson: null,
      createdAt: openedAt,
    })
    .run();

  app.db
    .update(repos)
    .set({
      lastOpenedAt: openedAt,
      openCount: sql`${repos.openCount} + 1`,
      updatedAt: openedAt,
    })
    .where(eq(repos.id, repoId))
    .run();
}

async function launchOr502(template: string, path: string) {
  try {
    await launch(template, path);
  } catch (error) {
    if (error instanceof LaunchError) {
      throw new ApiError(502, error.code, error.message, error.hint);
    }
    throw error;
  }
}

export async function actionRoutes(app: FastifyInstance) {
  const open = (
    suffix: string,
    templateKey: "editorCommand" | "terminalCommand" | "fileManagerCommand",
    eventType: string,
  ) =>
    app.post(`/api/repos/:id/${suffix}`, async (req) => {
      const { id } = req.params as { id: string };
      const { realPath } = assertRepoActionable(app, id);
      await launchOr502(getSettings(app)[templateKey], realPath);
      trackOpen(app, id, eventType);
      return { ok: true };
    });

  open("open-vscode", "editorCommand", "open_vscode");
  open("open-terminal", "terminalCommand", "open_terminal");
  open("open-file-manager", "fileManagerCommand", "open_file_manager");

  app.post("/api/repos/:id/open-remote", async (req) => {
    const { id } = req.params as { id: string };
    const { repo } = assertRepoActionable(app, id);
    if (!repo.remoteUrl) {
      throw new ApiError(
        409,
        "NO_REMOTE",
        "This repository has no remote URL",
        "Git metadata is collected during scans once git inspection lands",
      );
    }

    const openPkg = (await import("open")).default;
    await openPkg(repo.remoteUrl);
    trackOpen(app, id, "open_remote");
    return { ok: true };
  });
}
