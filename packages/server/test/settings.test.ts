import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

describe("settings", () => {
  it("returns defaults on a fresh db", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const res = await app.inject({ method: "GET", url: "/api/settings" });
    expect(res.statusCode).toBe(200);
    expect(res.json().editorCommand).toBe('code "{path}"');
    expect(res.json().scanDepth).toBe(6);
    expect(res.json().ignoredFolders).toEqual([]);
  });

  it("patch persists an override and merge survives restart", async () => {
    const dbPath = tmpDb();
    const app = buildApp({ dbPath });
    const patch = await app.inject({
      method: "PATCH",
      url: "/api/settings",
      payload: {
        terminalCommand: 'ghostty --working-directory "{path}"',
        scanDepth: 4,
      },
    });
    expect(patch.json().terminalCommand).toContain("ghostty");
    const app2 = buildApp({ dbPath });
    const res = await app2.inject({ method: "GET", url: "/api/settings" });
    expect(res.json().scanDepth).toBe(4);
    expect(res.json().editorCommand).toBe('code "{path}"');
  });

  it("rejects invalid scanDepth", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const res = await app.inject({
      method: "PATCH",
      url: "/api/settings",
      payload: { scanDepth: 0 },
    });
    expect(res.statusCode).toBe(400);
  });
});
