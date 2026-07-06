import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

async function seeded() {
  const app = buildApp({ dbPath: tmpDb() });
  const root = mkdtempSync(join(tmpdir(), "lunor-p-"));
  mkdirSync(join(root, "proj", ".git"), { recursive: true });
  await app.inject({
    method: "POST",
    url: "/api/scan-folders",
    payload: { path: root },
  });
  await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
  await app.scanQueue.onIdle();
  return {
    app,
    repo: (await app.inject({ method: "GET", url: "/api/repos" })).json()[0],
  };
}

describe("PATCH /api/repos/:id", () => {
  it("sets and clears note, toggles pin and archive", async () => {
    const { app, repo } = await seeded();
    let response = await app.inject({
      method: "PATCH",
      url: `/api/repos/${repo.id}`,
      payload: { note: "RAG experiment, keep", isPinned: true },
    });
    expect(response.json().note).toBe("RAG experiment, keep");
    expect(response.json().isPinned).toBe(true);
    response = await app.inject({
      method: "PATCH",
      url: `/api/repos/${repo.id}`,
      payload: { note: null, isArchived: true },
    });
    expect(response.json().note).toBe(null);
    expect(response.json().isArchived).toBe(true);
  });

  it("404 on unknown id, 400 on oversized note", async () => {
    const { app, repo } = await seeded();
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: "/api/repos/0192aaaa-aaaa-7aaa-aaaa-aaaaaaaaaaaa",
          payload: { isPinned: true },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: "PATCH",
          url: `/api/repos/${repo.id}`,
          payload: { note: "x".repeat(3000) },
        })
      ).statusCode,
    ).toBe(400);
  });

  it("removes a missing repo from the index, refuses a live one", async () => {
    const { app, repo } = await seeded();
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/repos/${repo.id}/index`,
        })
      ).statusCode,
    ).toBe(409);
    rmSync(repo.path, { recursive: true });
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();
    expect(
      (
        await app.inject({
          method: "DELETE",
          url: `/api/repos/${repo.id}/index`,
        })
      ).statusCode,
    ).toBe(204);
    expect(
      (
        await app.inject({ method: "GET", url: "/api/repos?filter=missing" })
      ).json(),
    ).toHaveLength(0);
  });
});
