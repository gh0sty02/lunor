import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

describe("phase 1 gate", () => {
  it("full flow over real HTTP: add folder, scan, list", async () => {
    const dbPath = join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");
    const root = mkdtempSync(join(tmpdir(), "lunor-repos-"));
    mkdirSync(join(root, "proj", ".git"), { recursive: true });

    const app = buildApp({ dbPath });
    await app.listen({ port: 0, host: "127.0.0.1" });
    const address = app.server.address();
    const port =
      typeof address === "object" && address !== null ? address.port : 0;
    const base = `http://127.0.0.1:${port}`;

    const created = await fetch(`${base}/api/scan-folders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: root }),
    });
    expect(created.status).toBe(201);
    await fetch(`${base}/api/scan-folders/scan-all`, { method: "POST" });
    await app.scanQueue.onIdle();
    const repos = await (await fetch(`${base}/api/repos`)).json();
    expect(repos).toHaveLength(1);
    expect(repos[0].name).toBe("proj");
    await app.close();
  });

  it("web production build exists", () => {
    expect(existsSync(resolve(__dirname, "../../web/dist/index.html"))).toBe(
      true,
    );
  });
});
