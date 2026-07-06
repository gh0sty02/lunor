import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

async function seeded() {
  const app = buildApp({ dbPath: tmpDb() });
  const root = mkdtempSync(join(tmpdir(), "lunor-q-"));
  for (const name of ["alpha-api", "beta-web"]) {
    mkdirSync(join(root, name, ".git"), { recursive: true });
  }
  await app.inject({
    method: "POST",
    url: "/api/scan-folders",
    payload: { path: root },
  });
  await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
  await app.scanQueue.onIdle();
  const repos = (await app.inject({ method: "GET", url: "/api/repos" })).json();
  return { app, repos };
}

describe("repo query", () => {
  it("searches name via fts", async () => {
    const { app } = await seeded();
    const res = (
      await app.inject({ method: "GET", url: "/api/repos?q=alpha" })
    ).json();
    expect(res.map((repo: { name: string }) => repo.name)).toEqual([
      "alpha-api",
    ]);
  });

  it("searches note content after patch", async () => {
    const { app, repos } = await seeded();
    const beta = repos.find(
      (repo: { name: string }) => repo.name === "beta-web",
    );
    await app.inject({
      method: "PATCH",
      url: `/api/repos/${beta.id}`,
      payload: { note: "pgvector retriever demo" },
    });
    const res = (
      await app.inject({ method: "GET", url: "/api/repos?q=pgvector" })
    ).json();
    expect(res.map((repo: { name: string }) => repo.name)).toEqual([
      "beta-web",
    ]);
  });

  it("archived excluded from default, shown by filter; pinned filter works", async () => {
    const { app, repos } = await seeded();
    const alpha = repos.find(
      (repo: { name: string }) => repo.name === "alpha-api",
    );
    const beta = repos.find(
      (repo: { name: string }) => repo.name === "beta-web",
    );
    await app.inject({
      method: "PATCH",
      url: `/api/repos/${alpha.id}`,
      payload: { isArchived: true },
    });
    await app.inject({
      method: "PATCH",
      url: `/api/repos/${beta.id}`,
      payload: { isPinned: true },
    });
    expect(
      (await app.inject({ method: "GET", url: "/api/repos" })).json(),
    ).toHaveLength(1);
    expect(
      (await app.inject({ method: "GET", url: "/api/repos?filter=archived" }))
        .json()
        .map((repo: { name: string }) => repo.name),
    ).toEqual(["alpha-api"]);
    expect(
      (await app.inject({ method: "GET", url: "/api/repos?filter=pinned" }))
        .json()
        .map((repo: { name: string }) => repo.name),
    ).toEqual(["beta-web"]);
  });

  it("sort=name is alphabetical", async () => {
    const { app } = await seeded();
    const res = (
      await app.inject({ method: "GET", url: "/api/repos?sort=name" })
    ).json();
    expect(res.map((repo: { name: string }) => repo.name)).toEqual([
      "alpha-api",
      "beta-web",
    ]);
  });

  it("folder filter accepts a comma-separated list of ids", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const rootA = mkdtempSync(join(tmpdir(), "lunor-qa-"));
    const rootB = mkdtempSync(join(tmpdir(), "lunor-qb-"));
    mkdirSync(join(rootA, "alpha-api", ".git"), { recursive: true });
    mkdirSync(join(rootB, "beta-web", ".git"), { recursive: true });
    const folderA = (
      await app.inject({
        method: "POST",
        url: "/api/scan-folders",
        payload: { path: rootA },
      })
    ).json();
    const folderB = (
      await app.inject({
        method: "POST",
        url: "/api/scan-folders",
        payload: { path: rootB },
      })
    ).json();
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();

    const both = (
      await app.inject({
        method: "GET",
        url: `/api/repos?folder=${folderA.id},${folderB.id}`,
      })
    )
      .json()
      .map((repo: { name: string }) => repo.name)
      .sort();
    expect(both).toEqual(["alpha-api", "beta-web"]);

    const onlyA = (
      await app.inject({
        method: "GET",
        url: `/api/repos?folder=${folderA.id}`,
      })
    )
      .json()
      .map((repo: { name: string }) => repo.name);
    expect(onlyA).toEqual(["alpha-api"]);
  });
});
