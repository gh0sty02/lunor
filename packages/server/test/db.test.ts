import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "../src/db/index.js";

type SqliteName = { name: string };

describe("openDb", () => {
  it("creates all tables in a fresh db file", () => {
    const dir = mkdtempSync(join(tmpdir(), "lunor-"));
    const { sqlite } = openDb(join(dir, "test.db"));
    const names = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
      )
      .all()
      .map((r) => (r as SqliteName).name);
    expect(names).toEqual(
      expect.arrayContaining([
        "scan_folders",
        "repos",
        "dependency_folders",
        "repo_events",
        "settings",
      ]),
    );
  });
});
