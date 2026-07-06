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

  it("repos_au trigger only fires on name/path/note changes, not every update", () => {
    const dir = mkdtempSync(join(tmpdir(), "lunor-"));
    const { sqlite } = openDb(join(dir, "test.db"));
    const now = new Date().toISOString();
    sqlite
      .prepare(
        `INSERT INTO repos (id, name, path, git_status, stack_markers, created_at, updated_at)
         VALUES ('r1', 'demo', '/tmp/demo', 'unknown', '[]', ?, ?)`,
      )
      .run(now, now);

    sqlite
      .prepare(
        "UPDATE repos SET size_bytes = 1234, updated_at = ? WHERE id = 'r1'",
      )
      .run(now);
    const beforeRename = sqlite
      .prepare(
        "SELECT name FROM repos_fts WHERE rowid = (SELECT rowid FROM repos WHERE id = 'r1')",
      )
      .get() as SqliteName;
    expect(beforeRename.name).toBe("demo");

    sqlite.prepare("UPDATE repos SET name = 'renamed' WHERE id = 'r1'").run();
    const afterRename = sqlite
      .prepare(
        "SELECT name FROM repos_fts WHERE rowid = (SELECT rowid FROM repos WHERE id = 'r1')",
      )
      .get() as SqliteName;
    expect(afterRename.name).toBe("renamed");
  });
});
