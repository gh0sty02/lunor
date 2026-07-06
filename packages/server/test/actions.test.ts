import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/services/launcher.js", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../src/services/launcher.js")>();
  return { ...original, launch: vi.fn(async () => {}) };
});

import { buildApp } from "../src/app.js";
import { launch } from "../src/services/launcher.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

async function seeded() {
  const app = buildApp({ dbPath: tmpDb() });
  const root = mkdtempSync(join(tmpdir(), "lunor-a-"));
  mkdirSync(join(root, "proj", ".git"), { recursive: true });
  await app.inject({
    method: "POST",
    url: "/api/scan-folders",
    payload: { path: root },
  });
  await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
  await app.scanQueue.onIdle();
  const repo = (
    await app.inject({ method: "GET", url: "/api/repos" })
  ).json()[0];
  return { app, root, repo };
}

describe("open actions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("open-vscode launches editor template and tracks usage", async () => {
    const { app, repo } = await seeded();
    const res = await app.inject({
      method: "POST",
      url: `/api/repos/${repo.id}/open-vscode`,
    });

    expect(res.statusCode).toBe(200);
    expect(launch).toHaveBeenCalledWith('code "{path}"', repo.path);

    const after = (
      await app.inject({ method: "GET", url: "/api/repos" })
    ).json()[0];
    expect(after.openCount).toBe(1);
    expect(after.lastOpenedAt).not.toBeNull();
  });

  it("refuses action on repo whose directory vanished", async () => {
    const { app, root, repo } = await seeded();
    rmSync(join(root, "proj"), { recursive: true });

    const res = await app.inject({
      method: "POST",
      url: `/api/repos/${repo.id}/open-vscode`,
    });

    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("REPO_MISSING");
    expect(launch).not.toHaveBeenCalled();
  });

  it("refuses action when scan folder disabled", async () => {
    const { app, repo } = await seeded();
    const folder = (
      await app.inject({ method: "GET", url: "/api/scan-folders" })
    ).json()[0];
    await app.inject({
      method: "PATCH",
      url: `/api/scan-folders/${folder.id}`,
      payload: { isEnabled: false },
    });

    const res = await app.inject({
      method: "POST",
      url: `/api/repos/${repo.id}/open-terminal`,
    });

    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("FOLDER_DISABLED");
  });

  it("open-remote without a remote is 409 NO_REMOTE", async () => {
    const { app, repo } = await seeded();
    const res = await app.inject({
      method: "POST",
      url: `/api/repos/${repo.id}/open-remote`,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("NO_REMOTE");
  });
});
