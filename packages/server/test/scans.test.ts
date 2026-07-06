import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");
type RepoRow = { name: string; isMissing: boolean };

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), "lunor-scan-"));
  mkdirSync(join(root, "repo-1", ".git"), { recursive: true });
  mkdirSync(join(root, "repo-2", ".git"), { recursive: true });
  return root;
}

describe("scans", () => {
  it("scan-all discovers repos into the db", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const root = fixtureRoot();
    await app.inject({
      method: "POST",
      url: "/api/scan-folders",
      payload: { path: root },
    });
    const res = await app.inject({
      method: "POST",
      url: "/api/scan-folders/scan-all",
    });
    expect(res.statusCode).toBe(202);
    await app.scanQueue.onIdle();
    const repos = (
      await app.inject({ method: "GET", url: "/api/repos" })
    ).json() as RepoRow[];
    expect(repos.map((r) => r.name).sort()).toEqual(["repo-1", "repo-2"]);
    expect(
      (await app.inject({ method: "GET", url: "/api/scans/current" })).json()
        .state,
    ).toBe("done");
  });
  it("rescan marks vanished repo as missing, does not delete it", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const root = fixtureRoot();
    await app.inject({
      method: "POST",
      url: "/api/scan-folders",
      payload: { path: root },
    });
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();
    rmSync(join(root, "repo-2"), { recursive: true });
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();
    const repos = (
      await app.inject({ method: "GET", url: "/api/repos" })
    ).json() as RepoRow[];
    const gone = repos.find((r) => r.name === "repo-2");
    if (!gone) {
      throw new Error("repo-2 not found");
    }
    expect(gone.isMissing).toBe(true);
  });

  it("rescans many repos without relying on unbounded SQL parameter lists", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const root = mkdtempSync(join(tmpdir(), "lunor-scan-"));
    for (let i = 0; i < 525; i++) {
      mkdirSync(join(root, `repo-${i}`, ".git"), { recursive: true });
    }

    await app.inject({
      method: "POST",
      url: "/api/scan-folders",
      payload: { path: root },
    });
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();

    for (let i = 0; i < 505; i++) {
      rmSync(join(root, `repo-${i}`), { recursive: true });
    }
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();

    const repos = (
      await app.inject({ method: "GET", url: "/api/repos" })
    ).json() as RepoRow[];
    expect(repos).toHaveLength(525);
    expect(repos.filter((repo) => repo.isMissing)).toHaveLength(505);
  });

  it("disabled folder is not scanned", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const root = fixtureRoot();
    const created = (
      await app.inject({
        method: "POST",
        url: "/api/scan-folders",
        payload: { path: root },
      })
    ).json();
    await app.inject({
      method: "PATCH",
      url: `/api/scan-folders/${created.id}`,
      payload: { isEnabled: false },
    });
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();
    expect(
      (await app.inject({ method: "GET", url: "/api/repos" })).json(),
    ).toHaveLength(0);
  });
  it("scan settings control depth and ignored folders", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const root = mkdtempSync(join(tmpdir(), "lunor-scan-"));
    mkdirSync(join(root, "top-repo", ".git"), { recursive: true });
    mkdirSync(join(root, "nested", "deep-repo", ".git"), { recursive: true });
    mkdirSync(join(root, "ignored-root", "ignored-repo", ".git"), {
      recursive: true,
    });

    await app.inject({
      method: "PATCH",
      url: "/api/settings",
      payload: { scanDepth: 0 + 1, ignoredFolders: ["ignored-root"] },
    });
    await app.inject({
      method: "POST",
      url: "/api/scan-folders",
      payload: { path: root },
    });
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();

    const repos = (
      await app.inject({ method: "GET", url: "/api/repos" })
    ).json() as RepoRow[];

    expect(repos.map((r) => r.name)).toEqual(["top-repo"]);
  });
  it("sizing pass fills sizes and dependency folders", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const root = mkdtempSync(join(tmpdir(), "lunor-scan-"));
    mkdirSync(join(root, "app", ".git"), { recursive: true });
    writeFileSync(join(root, "app", "index.js"), "x".repeat(1000));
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
    expect(repo.sizeBytes).toBeGreaterThanOrEqual(6000);
    expect(repo.depsSizeBytes).toBeGreaterThanOrEqual(5000);
    expect(repo.depsSizeBytes).toBeLessThan(repo.sizeBytes);
  });
});
