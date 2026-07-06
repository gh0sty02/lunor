import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { discoverRepos } from "../src/services/scanner.js";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "lunor-scan-"));
  mkdirSync(join(root, "app-a", ".git"), { recursive: true });
  writeFileSync(join(root, "app-a", "package.json"), "{}");
  mkdirSync(join(root, "work", "app-b", ".git"), { recursive: true });
  writeFileSync(join(root, "work", "app-b", "pyproject.toml"), "");
  mkdirSync(join(root, "notes"));
  mkdirSync(join(root, "app-a", "vendor-x", ".git"), { recursive: true });
  mkdirSync(join(root, "node_modules", "dep", ".git"), { recursive: true });
  return root;
}

describe("discoverRepos", () => {
  it("finds git repos, skips nested and skip-listed, detects markers", async () => {
    const root = fixture();
    const { repos } = await discoverRepos(root);
    const paths = repos.map((r) => r.path).sort();
    expect(paths).toEqual([join(root, "app-a"), join(root, "work", "app-b")]);
    expect(repos.find((r) => r.name === "app-a")?.stackMarkers).toEqual([
      "node",
    ]);
    expect(repos.find((r) => r.name === "app-b")?.stackMarkers).toEqual([
      "python",
    ]);
  });
  it("does not follow symlinks", async () => {
    const root = fixture();
    const outside = mkdtempSync(join(tmpdir(), "lunor-outside-"));
    mkdirSync(join(outside, "evil", ".git"), { recursive: true });
    symlinkSync(outside, join(root, "link-out"));
    const { repos } = await discoverRepos(root);
    expect(repos.some((r) => r.path.includes("evil"))).toBe(false);
  });
  it("respects maxDepth", async () => {
    const root = fixture();
    const { repos } = await discoverRepos(root, { maxDepth: 1 });
    expect(repos.map((r) => r.name)).toEqual(["app-a"]);
  });
});
