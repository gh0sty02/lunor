import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  canReuseDependencySize,
  canReuseRepoSize,
  detectDepFolders,
  dirSize,
  parseDuOutput,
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
  it("parses Linux and macOS du output", () => {
    expect(parseDuOutput("123\t/tmp/repo\n")).toBe(123);
    expect(parseDuOutput("7\t/tmp/repo\n", true)).toBe(7168);
    expect(parseDuOutput("not-a-size\t/tmp/repo\n")).toBe(0);
  });

  it("reuses cached repo sizing only when source mtimes match", () => {
    expect(
      canReuseRepoSize(
        { rootMtimeMs: 10, lockfileMtimeMs: 20, sizedAt: "30" },
        { rootMtimeMs: 10, lockfileMtimeMs: 20 },
      ),
    ).toBe(true);
    expect(
      canReuseRepoSize(
        { rootMtimeMs: 10, lockfileMtimeMs: 20, sizedAt: "30" },
        { rootMtimeMs: 11, lockfileMtimeMs: 20 },
      ),
    ).toBe(false);
  });

  it("reuses cached dependency sizing when the dependency root is unchanged", () => {
    expect(canReuseDependencySize({ rootMtimeMs: 10, sizeBytes: 42 }, 10)).toBe(
      true,
    );
    expect(canReuseDependencySize({ rootMtimeMs: 10, sizeBytes: 42 }, 11)).toBe(
      false,
    );
    expect(
      canReuseDependencySize({ rootMtimeMs: null, sizeBytes: 42 }, 10),
    ).toBe(false);
  });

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
    expect(depSizes.get(nodeModules.path)).toBeGreaterThanOrEqual(5000);
    expect(totalBytes).toBeGreaterThanOrEqual(6000);
    expect(totalBytes).toBeLessThan(100_000);

    const plainDirSize = await dirSize(repo);
    expect(totalBytes).toBeGreaterThanOrEqual(plainDirSize);
  });
});
