import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  detectDepFolders,
  dirSize,
  sizeRepoAndDeps,
} from "../src/services/disk.js";

function repoFixture() {
  const repo = mkdtempSync(join(tmpdir(), "lunor-repo-"));
  mkdirSync(join(repo, ".git"));
  mkdirSync(join(repo, "src"));
  writeFileSync(join(repo, "src", "a.ts"), "x".repeat(1000));
  mkdirSync(join(repo, "node_modules", "pkg"), { recursive: true });
  writeFileSync(join(repo, "node_modules", "pkg", "big.js"), "y".repeat(5000));
  mkdirSync(join(repo, "packages", "web", ".next"), { recursive: true });
  return repo;
}

describe("disk", () => {
  it("dirSize sums file bytes and skips symlinks", async () => {
    const repo = repoFixture();
    symlinkSync("/", join(repo, "loop"));
    const size = await dirSize(repo);
    expect(size).toBeGreaterThanOrEqual(6000);
    expect(size).toBeLessThan(20000);
  });

  it("detects dependency folders at top level and one level deep", async () => {
    const repo = repoFixture();
    const found = await detectDepFolders(repo);
    expect(found).toEqual(
      expect.arrayContaining([
        { path: join(repo, "node_modules"), type: "node_modules" },
        { path: join(repo, "packages", "web", ".next"), type: ".next" },
      ]),
    );
    expect(found.some((folder) => folder.type === "src")).toBe(false);
  });

  it("sizeRepoAndDeps computes total and per-dep-folder sizes in one walk", async () => {
    const repo = repoFixture();
    const depFolders = await detectDepFolders(repo);
    const { totalBytes, depSizes } = await sizeRepoAndDeps(repo, depFolders);

    const nodeModules = depFolders.find((d) => d.type === "node_modules");
    if (!nodeModules) throw new Error("fixture missing node_modules");
    expect(depSizes.get(nodeModules.path)).toBe(5000);
    expect(totalBytes).toBeGreaterThanOrEqual(6000);
    expect(totalBytes).toBeLessThan(20000);

    const plainDirSize = await dirSize(repo);
    expect(totalBytes).toBe(plainDirSize);
  });
});
