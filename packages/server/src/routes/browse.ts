import { type Dirent, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { BrowseDirResult } from "@lunor/shared";
import type { FastifyInstance } from "fastify";
import { ApiError } from "../app.js";

export async function browseRoutes(app: FastifyInstance) {
  app.get("/api/browse-dirs", async (req) => {
    const { path: rawPath } = req.query as { path?: string };
    const target = resolve(rawPath?.trim() || homedir());

    let dirents: Dirent[];
    try {
      dirents = readdirSync(target, { withFileTypes: true });
    } catch {
      throw new ApiError(400, "VALIDATION", `Cannot read directory: ${target}`);
    }

    const entries = dirents
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .map((entry) => ({ name: entry.name, path: join(target, entry.name) }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const parent = dirname(target);
    return BrowseDirResult.parse({
      path: target,
      parent: parent === target ? null : parent,
      entries,
    });
  });
}
