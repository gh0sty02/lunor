import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

export function tmpDb() {
  return join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");
}

describe("app", () => {
  it("health returns ok", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });
  it("unknown route returns error envelope", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const res = await app.inject({ method: "GET", url: "/api/nope" });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe("NOT_FOUND");
  });
});
