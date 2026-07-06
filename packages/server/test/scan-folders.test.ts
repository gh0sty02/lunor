import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");
const tmpDir = () => mkdtempSync(join(tmpdir(), "lunor-folder-"));

describe("scan-folders", () => {
  it("creates and lists a folder", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const dir = tmpDir();
    const post = await app.inject({
      method: "POST",
      url: "/api/scan-folders",
      payload: { path: dir },
    });
    expect(post.statusCode).toBe(201);
    const list = await app.inject({ method: "GET", url: "/api/scan-folders" });
    expect(list.json()).toHaveLength(1);
    expect(list.json()[0].path).toBe(dir);
    expect(list.json()[0].isEnabled).toBe(true);
  });
  it("rejects a non-existent directory", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const res = await app.inject({
      method: "POST",
      url: "/api/scan-folders",
      payload: { path: "/does/not/exist-xyz" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("NOT_A_DIRECTORY");
  });
  it("rejects a duplicate path", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const dir = tmpDir();
    await app.inject({
      method: "POST",
      url: "/api/scan-folders",
      payload: { path: dir },
    });
    const dup = await app.inject({
      method: "POST",
      url: "/api/scan-folders",
      payload: { path: dir },
    });
    expect(dup.statusCode).toBe(409);
  });
  it("disables via PATCH and deletes", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const dir = tmpDir();
    const created = (
      await app.inject({
        method: "POST",
        url: "/api/scan-folders",
        payload: { path: dir },
      })
    ).json();
    const patch = await app.inject({
      method: "PATCH",
      url: `/api/scan-folders/${created.id}`,
      payload: { isEnabled: false },
    });
    expect(patch.json().isEnabled).toBe(false);
    const del = await app.inject({
      method: "DELETE",
      url: `/api/scan-folders/${created.id}`,
    });
    expect(del.statusCode).toBe(204);
  });
});
