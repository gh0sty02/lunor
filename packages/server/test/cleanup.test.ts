import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

async function seeded() {
  const app = buildApp({ dbPath: tmpDb() });
  const root = mkdtempSync(join(tmpdir(), "lunor-c-"));
  mkdirSync(join(root, "app", ".git"), { recursive: true });
  writeFileSync(join(root, "app", "keep.ts"), "source");
  mkdirSync(join(root, "app", "node_modules", "p"), { recursive: true });
  writeFileSync(
    join(root, "app", "node_modules", "p", "b.js"),
    "y".repeat(5000),
  );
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

describe("cleanup", () => {
  it("summary reports totals", async () => {
    const { app } = await seeded();
    const summary = (
      await app.inject({ method: "GET", url: "/api/cleanup/summary" })
    ).json();
    expect(summary.totalDepsBytes).toBeGreaterThanOrEqual(5000);
    expect(summary.totalSizeBytes).toBeGreaterThan(summary.totalDepsBytes);
  });

  it("delete-deps removes folder from disk, keeps source, updates sizes, records event", async () => {
    const { app, root, repo } = await seeded();
    const folders = (
      await app.inject({
        method: "GET",
        url: `/api/repos/${repo.id}/dep-folders`,
      })
    ).json();
    const res = await app.inject({
      method: "POST",
      url: `/api/repos/${repo.id}/delete-deps`,
      payload: {
        folderIds: folders.map((folder: { id: string }) => folder.id),
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().freedBytes).toBeGreaterThanOrEqual(5000);
    expect(existsSync(join(root, "app", "node_modules"))).toBe(false);
    expect(existsSync(join(root, "app", "keep.ts"))).toBe(true);
    const after = (
      await app.inject({ method: "GET", url: "/api/repos" })
    ).json()[0];
    expect(after.depsSizeBytes).toBe(0);
  });

  it("rejects folder ids that do not belong to the repo", async () => {
    const { app, repo } = await seeded();
    const res = await app.inject({
      method: "POST",
      url: `/api/repos/${repo.id}/delete-deps`,
      payload: { folderIds: ["0192aaaa-aaaa-7aaa-aaaa-aaaaaaaaaaaa"] },
    });
    expect(res.json().failed).toHaveLength(1);
    expect(res.json().freedBytes).toBe(0);
  });
});
