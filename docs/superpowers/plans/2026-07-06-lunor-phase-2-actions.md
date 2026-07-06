# Lunor Phase 2: Actions, Folder Picker, UX Debt Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open repos in editor/terminal/file manager with usage tracking, add scan folders via a server-driven folder picker, manage folders from the dashboard, and clear the Phase 2-owned UX debt (UX-1..6, 8 interim, 10..13).

**Architecture:** New services `platform.ts` (environment detection + default command templates), `launcher.ts` (template → argv, execa, no shell), `guard.ts` (single validation choke point for repo actions), settings key-value routes, read-only `fs/browse` route. Web gains a toast system, folder picker modal, folder management panel, and row actions.

**Tech Stack:** adds `execa@^9` to `@lunor/server`. Everything else unchanged from Phase 1.

## Global Constraints

Same as Phase 1 plan header (127.0.0.1 only, no shell, IDs not paths, ISO timestamps, UUIDv7, "Scan Folder" vocabulary, commit per green cycle, no co-author lines). Additions:

- `fs/browse` is strictly read-only: directories only, no hidden dirs, no symlink following, no files.
- Every new mutation in the web app ships pending + error UI in the same task (UX debt practice 1).

## Existing interfaces consumed (Phase 1, verified in code)

- `buildApp({ dbPath })`, decorations `app.db`, `app.sqlite`, `app.scanQueue`, class `ApiError(status, code, message, hint?)` from `packages/server/src/app.ts`.
- Tables `scanFolders`, `repos`, `repoEvents`, `settings` from `packages/server/src/db/schema.ts`.
- `repoToDto(row)` from `packages/server/src/routes/repos.ts`.
- Web: `api<T>(path, init?)` from `packages/web/src/api/client.ts`; screens `Onboarding`, `Dashboard`; `ScanStrip`.

---

### Task 1: Platform adapter

**Files:**
- Create: `packages/server/src/services/platform.ts`
- Test: `packages/server/test/platform.test.ts`

**Interfaces:**
- Produces: `detectPlatform(env?: { platform?: string; procVersion?: string }): "linux" | "wsl" | "win32"`; `defaultTemplates(p: Platform): { editorCommand: string; terminalCommand: string; fileManagerCommand: string }`; `browseRoots(p: Platform, home: string): string[]`.

- [ ] **Step 1: Failing test**

`packages/server/test/platform.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { browseRoots, defaultTemplates, detectPlatform } from "../src/services/platform.js";

describe("platform", () => {
  it("detects wsl from proc version", () => {
    expect(detectPlatform({ platform: "linux", procVersion: "Linux version 5.15.153.1-microsoft-standard-WSL2" })).toBe("wsl");
    expect(detectPlatform({ platform: "linux", procVersion: "Linux version 6.8.0-generic" })).toBe("linux");
    expect(detectPlatform({ platform: "win32" })).toBe("win32");
  });
  it("provides templates per platform", () => {
    expect(defaultTemplates("linux").editorCommand).toBe('code "{path}"');
    expect(defaultTemplates("win32").terminalCommand).toBe('wt -d "{path}"');
    expect(defaultTemplates("linux").fileManagerCommand).toBe('xdg-open "{path}"');
    expect(defaultTemplates("win32").fileManagerCommand).toBe('explorer.exe "{path}"');
  });
  it("browse roots include home always", () => {
    expect(browseRoots("linux", "/home/x")).toEqual(["/home/x"]);
  });
});
```

- [ ] **Step 2: Run, verify fail** - `pnpm --filter @lunor/server test platform` → FAIL.

- [ ] **Step 3: Implement**

`packages/server/src/services/platform.ts`:
```ts
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export type Platform = "linux" | "wsl" | "win32";

export function detectPlatform(env?: { platform?: string; procVersion?: string }): Platform {
  const platform = env?.platform ?? process.platform;
  if (platform === "win32") return "win32";
  let procVersion = env?.procVersion;
  if (procVersion === undefined) {
    try {
      procVersion = readFileSync("/proc/version", "utf8");
    } catch {
      procVersion = "";
    }
  }
  return /microsoft/i.test(procVersion) ? "wsl" : "linux";
}

export function defaultTemplates(p: Platform) {
  return {
    editorCommand: 'code "{path}"',
    terminalCommand: p === "win32" ? 'wt -d "{path}"' : 'x-terminal-emulator --working-directory="{path}"',
    fileManagerCommand: p === "win32" ? 'explorer.exe "{path}"' : 'xdg-open "{path}"',
  };
}

export function browseRoots(p: Platform, home: string): string[] {
  const roots = [home];
  if (p === "wsl") {
    try {
      for (const d of readdirSync("/mnt", { withFileTypes: true }))
        if (d.isDirectory()) roots.push(join("/mnt", d.name));
    } catch {}
  }
  if (p === "win32") {
    for (const letter of "CDEFGH") {
      try {
        readdirSync(`${letter}:\\`);
        roots.push(`${letter}:\\`);
      } catch {}
    }
  }
  return roots;
}
```

- [ ] **Step 4: Run, verify pass.** **Step 5: Commit** - `git commit -am "feat(server): platform adapter (detection, templates, browse roots)"`

---

### Task 2: Settings contract and routes

**Files:**
- Modify: `packages/shared/src/index.ts` (append), `packages/server/src/app.ts` (register)
- Create: `packages/server/src/routes/settings.ts`
- Test: `packages/server/test/settings.test.ts`

**Interfaces:**
- Produces (shared): `Settings = z.object({ editorCommand, terminalCommand, fileManagerCommand: z.string(); scanDepth: z.number().int().min(1).max(12); ignoredFolders: z.array(z.string()) })`, `SettingsPatch = Settings.partial()`, types `SettingsT`, `SettingsPatchT`.
- Produces (server): `GET /api/settings` → `SettingsT` (defaults merged with stored overrides); `PATCH /api/settings` → updated `SettingsT`; helper `getSettings(app): SettingsT` exported from the route module for other services.

- [ ] **Step 1: Failing test**

`packages/server/test/settings.test.ts`:
```ts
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
      method: "PATCH", url: "/api/settings",
      payload: { terminalCommand: 'ghostty --working-directory "{path}"', scanDepth: 4 },
    });
    expect(patch.json().terminalCommand).toContain("ghostty");
    const app2 = buildApp({ dbPath });
    const res = await app2.inject({ method: "GET", url: "/api/settings" });
    expect(res.json().scanDepth).toBe(4);
    expect(res.json().editorCommand).toBe('code "{path}"');
  });
  it("rejects invalid scanDepth", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const res = await app.inject({ method: "PATCH", url: "/api/settings", payload: { scanDepth: 0 } });
    expect(res.statusCode).toBe(400);
  });
});
```

- [ ] **Step 2: Run, verify fail.**

- [ ] **Step 3: Implement**

Append to `packages/shared/src/index.ts`:
```ts
export const Settings = z.object({
  editorCommand: z.string().min(1),
  terminalCommand: z.string().min(1),
  fileManagerCommand: z.string().min(1),
  scanDepth: z.number().int().min(1).max(12),
  ignoredFolders: z.array(z.string()),
});
export const SettingsPatch = Settings.partial();
export type SettingsT = z.infer<typeof Settings>;
export type SettingsPatchT = z.infer<typeof SettingsPatch>;
```

`packages/server/src/routes/settings.ts`:
```ts
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { homedir } from "node:os";
import { Settings, SettingsPatch, type SettingsT } from "@lunor/shared";
import { settings } from "../db/schema.js";
import { defaultTemplates, detectPlatform } from "../services/platform.js";

const now = () => new Date().toISOString();

export function getSettings(app: FastifyInstance): SettingsT {
  const defaults: SettingsT = {
    ...defaultTemplates(detectPlatform()),
    scanDepth: 6,
    ignoredFolders: [],
  };
  const rows = app.db.select().from(settings).all();
  const stored = Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)]));
  return Settings.parse({ ...defaults, ...stored });
}

export async function settingsRoutes(app: FastifyInstance) {
  app.get("/api/settings", async () => getSettings(app));
  app.patch("/api/settings", async (req) => {
    const patch = SettingsPatch.parse(req.body);
    for (const [key, value] of Object.entries(patch)) {
      const existing = app.db.select().from(settings).where(eq(settings.key, key)).get();
      if (existing)
        app.db.update(settings).set({ value: JSON.stringify(value), updatedAt: now() }).where(eq(settings.key, key)).run();
      else app.db.insert(settings).values({ key, value: JSON.stringify(value), updatedAt: now() }).run();
    }
    return getSettings(app);
  });
}
```

In `app.ts`: `app.register(settingsRoutes);` (import from `./routes/settings.js`).
Also wire `scanDepth`/`ignoredFolders` into the queue: in `scan-queue.ts` `run()`, replace the bare `discoverRepos(folder.path, { shouldCancel })` call with settings-aware options. The queue constructor gains the accessor:
```ts
// scan-queue.ts constructor becomes:
constructor(private db: Db, private settingsProvider: () => { scanDepth: number; ignoredFolders: string[] }) {}
// discovery call becomes:
const { repos: found } = await discoverRepos(folder.path, {
  maxDepth: this.settingsProvider().scanDepth,
  ignore: this.settingsProvider().ignoredFolders,
  shouldCancel: () => this.cancelled,
});
```
In `app.ts`: `app.decorate("scanQueue", new ScanQueue(db, () => getSettings(app)));`

- [ ] **Step 4: Run all server tests, verify pass** (existing scan tests must still pass with the new constructor arg). **Step 5: Commit** - `git commit -am "feat(server): settings routes with platform defaults, scan honors depth/ignores"`

---

### Task 3: Launcher service

**Files:**
- Create: `packages/server/src/services/launcher.ts`
- Modify: `packages/server/package.json` (add `"execa": "^9.5.0"` to dependencies, then `pnpm install`)
- Test: `packages/server/test/launcher.test.ts`

**Interfaces:**
- Produces: `parseTemplate(template: string, path: string): { cmd: string; args: string[] }` (throws `LaunchError` on empty/invalid); `launch(template: string, path: string): Promise<void>` (spawns detached via execa, never shell); `export class LaunchError extends Error { constructor(public code: "BAD_TEMPLATE" | "SPAWN_FAILED", message: string, public hint?: string) }`.

- [ ] **Step 1: Failing test**

`packages/server/test/launcher.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { parseTemplate } from "../src/services/launcher.js";

describe("parseTemplate", () => {
  it("substitutes {path} as a whole argument", () => {
    expect(parseTemplate('code "{path}"', "/a/b c")).toEqual({ cmd: "code", args: ["/a/b c"] });
  });
  it("handles flag-embedded path", () => {
    expect(parseTemplate('ghostty --working-directory="{path}"', "/x y")).toEqual({
      cmd: "ghostty", args: ["--working-directory=/x y"],
    });
  });
  it("no shell metacharacters survive as syntax", () => {
    const r = parseTemplate('code "{path}"', '/tmp/$(rm -rf ~); echo pwned');
    expect(r.args).toEqual(['/tmp/$(rm -rf ~); echo pwned']); // literal arg, never interpreted
  });
  it("rejects empty template", () => {
    expect(() => parseTemplate("", "/x")).toThrow();
  });
});
```

- [ ] **Step 2: Run, verify fail.**

- [ ] **Step 3: Implement**

`packages/server/src/services/launcher.ts`:
```ts
import { execa } from "execa";

export class LaunchError extends Error {
  constructor(
    public code: "BAD_TEMPLATE" | "SPAWN_FAILED",
    message: string,
    public hint?: string,
  ) {
    super(message);
  }
}

// Tokenize by whitespace, honoring double quotes; then substitute {path}
// INSIDE the resulting tokens so the path always stays one argument.
export function parseTemplate(template: string, path: string) {
  const tokens: string[] = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(template)) !== null) tokens.push(m[1] ?? m[2] ?? "");
  if (tokens.length === 0) throw new LaunchError("BAD_TEMPLATE", "Command template is empty");
  const substituted = tokens.map((t) => t.replaceAll("{path}", path));
  return { cmd: substituted[0]!, args: substituted.slice(1) };
}

export async function launch(template: string, path: string): Promise<void> {
  const { cmd, args } = parseTemplate(template, path);
  try {
    const child = execa(cmd, args, { detached: true, stdio: "ignore" });
    child.unref();
    // Give immediate spawn failures (ENOENT) a moment to surface.
    await new Promise<void>((resolve, reject) => {
      child.once("spawn", () => resolve());
      child.once("error", (e) => reject(e));
    });
  } catch (e) {
    const msg = (e as NodeJS.ErrnoException).code === "ENOENT"
      ? `Command not found: ${cmd}`
      : (e as Error).message;
    throw new LaunchError("SPAWN_FAILED", msg, `Check the command template in Settings (current: ${template})`);
  }
}
```

- [ ] **Step 4: Run, verify pass.** **Step 5: Commit** - `git commit -am "feat(server): launcher (template to argv, shell-free spawn)"`

---

### Task 4: Safety guard and open-action routes

**Files:**
- Create: `packages/server/src/services/guard.ts`, `packages/server/src/routes/actions.ts`
- Modify: `packages/server/src/app.ts` (register)
- Test: `packages/server/test/actions.test.ts`

**Interfaces:**
- Produces: `assertRepoActionable(app: FastifyInstance, repoId: string): { repo: RepoRow; realPath: string }` - throws `ApiError` 404 NOT_FOUND / 409 REPO_MISSING / 403 OUT_OF_SCOPE (realpath escapes its scan folder) / 409 FOLDER_DISABLED. Routes: `POST /api/repos/:id/open-vscode | open-terminal | open-file-manager | open-remote`, each records a `repo_events` row (`event_type` = `open_vscode` etc.), bumps `last_opened_at` + `open_count`, returns `{ ok: true }`. `open-remote` throws 409 NO_REMOTE when `remote_url` is null.
- Consumes: `getSettings` (Task 2), `launch`/`LaunchError` (Task 3), `ApiError`, schema.

- [ ] **Step 1: Failing tests**

`packages/server/test/actions.test.ts`:
```ts
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";

vi.mock("../src/services/launcher.js", async (importOriginal) => {
  const orig = await importOriginal<typeof import("../src/services/launcher.js")>();
  return { ...orig, launch: vi.fn(async () => {}) };
});
import { launch } from "../src/services/launcher.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

async function seeded() {
  const app = buildApp({ dbPath: tmpDb() });
  const root = mkdtempSync(join(tmpdir(), "lunor-a-"));
  mkdirSync(join(root, "proj", ".git"), { recursive: true });
  await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: root } });
  await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
  await app.scanQueue.onIdle();
  const repo = (await app.inject({ method: "GET", url: "/api/repos" })).json()[0];
  return { app, root, repo };
}

describe("open actions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("open-vscode launches editor template and tracks usage", async () => {
    const { app, repo } = await seeded();
    const res = await app.inject({ method: "POST", url: `/api/repos/${repo.id}/open-vscode` });
    expect(res.statusCode).toBe(200);
    expect(launch).toHaveBeenCalledWith('code "{path}"', repo.path);
    const after = (await app.inject({ method: "GET", url: "/api/repos" })).json()[0];
    expect(after.openCount).toBe(1);
    expect(after.lastOpenedAt).not.toBeNull();
  });
  it("refuses action on repo whose directory vanished", async () => {
    const { app, root, repo } = await seeded();
    rmSync(join(root, "proj"), { recursive: true });
    const res = await app.inject({ method: "POST", url: `/api/repos/${repo.id}/open-vscode` });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("REPO_MISSING");
    expect(launch).not.toHaveBeenCalled();
  });
  it("refuses action when scan folder disabled", async () => {
    const { app, repo } = await seeded();
    const folder = (await app.inject({ method: "GET", url: "/api/scan-folders" })).json()[0];
    await app.inject({ method: "PATCH", url: `/api/scan-folders/${folder.id}`, payload: { isEnabled: false } });
    const res = await app.inject({ method: "POST", url: `/api/repos/${repo.id}/open-terminal` });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("FOLDER_DISABLED");
  });
  it("open-remote without a remote is 409 NO_REMOTE", async () => {
    const { app, repo } = await seeded();
    const res = await app.inject({ method: "POST", url: `/api/repos/${repo.id}/open-remote` });
    expect(res.json().error.code).toBe("NO_REMOTE");
  });
});
```

- [ ] **Step 2: Run, verify fail.**

- [ ] **Step 3: Implement guard**

`packages/server/src/services/guard.ts`:
```ts
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { realpathSync, statSync } from "node:fs";
import { sep } from "node:path";
import { ApiError } from "../app.js";
import { repos, scanFolders } from "../db/schema.js";

export function assertRepoActionable(app: FastifyInstance, repoId: string) {
  const repo = app.db.select().from(repos).where(eq(repos.id, repoId)).get();
  if (!repo) throw new ApiError(404, "NOT_FOUND", "Repository not found");
  if (!repo.scanFolderId) throw new ApiError(409, "OUT_OF_SCOPE", "Repository is not under any scan folder");
  const folder = app.db.select().from(scanFolders).where(eq(scanFolders.id, repo.scanFolderId)).get();
  if (!folder) throw new ApiError(409, "OUT_OF_SCOPE", "Owning scan folder no longer exists");
  if (folder.isEnabled !== 1)
    throw new ApiError(409, "FOLDER_DISABLED", "Owning scan folder is disabled", "Re-enable it in folder management");

  let realPath: string;
  try {
    realPath = realpathSync(repo.path);
    if (!statSync(realPath).isDirectory()) throw new Error();
  } catch {
    throw new ApiError(409, "REPO_MISSING", "Repository directory no longer exists on disk", "Rescan to update the index");
  }
  if (realPath !== folder.path && !realPath.startsWith(folder.path + sep))
    throw new ApiError(403, "OUT_OF_SCOPE", "Repository path escapes its scan folder");
  return { repo, realPath };
}
```

- [ ] **Step 4: Implement routes**

`packages/server/src/routes/actions.ts`:
```ts
import type { FastifyInstance } from "fastify";
import { eq, sql } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import { ApiError } from "../app.js";
import { repoEvents, repos } from "../db/schema.js";
import { assertRepoActionable } from "../services/guard.js";
import { LaunchError, launch } from "../services/launcher.js";
import { getSettings } from "./settings.js";

const now = () => new Date().toISOString();

function trackOpen(app: FastifyInstance, repoId: string, eventType: string) {
  app.db.insert(repoEvents).values({ id: uuidv7(), repoId, eventType, metadataJson: null, createdAt: now() }).run();
  app.db.update(repos)
    .set({ lastOpenedAt: now(), openCount: sql`${repos.openCount} + 1`, updatedAt: now() })
    .where(eq(repos.id, repoId)).run();
}

async function launchOr502(template: string, path: string) {
  try {
    await launch(template, path);
  } catch (e) {
    if (e instanceof LaunchError) throw new ApiError(502, e.code, e.message, e.hint);
    throw e;
  }
}

export async function actionRoutes(app: FastifyInstance) {
  const open = (suffix: string, templateKey: "editorCommand" | "terminalCommand" | "fileManagerCommand", event: string) =>
    app.post(`/api/repos/:id/${suffix}`, async (req) => {
      const { id } = req.params as { id: string };
      const { realPath } = assertRepoActionable(app, id);
      await launchOr502(getSettings(app)[templateKey], realPath);
      trackOpen(app, id, event);
      return { ok: true };
    });

  open("open-vscode", "editorCommand", "open_vscode");
  open("open-terminal", "terminalCommand", "open_terminal");
  open("open-file-manager", "fileManagerCommand", "open_file_manager");

  app.post("/api/repos/:id/open-remote", async (req) => {
    const { id } = req.params as { id: string };
    const { repo } = assertRepoActionable(app, id);
    if (!repo.remoteUrl)
      throw new ApiError(409, "NO_REMOTE", "This repository has no remote URL", "Git metadata is collected during scans once git inspection lands");
    const openPkg = (await import("open")).default;
    await openPkg(repo.remoteUrl);
    trackOpen(app, id, "open_remote");
    return { ok: true };
  });
}
```

Register in `app.ts`: `app.register(actionRoutes);`

- [ ] **Step 5: Run, verify pass (all server tests).** **Step 6: Commit** - `git commit -am "feat(server): safety guard and open actions with usage tracking"`

---

### Task 5: Filesystem browse endpoint (folder picker backend, FR12)

**Files:**
- Create: `packages/server/src/routes/fs-browse.ts`
- Modify: `packages/server/src/app.ts` (register), `packages/shared/src/index.ts` (append `BrowseResponse`)
- Test: `packages/server/test/fs-browse.test.ts`

**Interfaces:**
- Produces: `GET /api/fs/browse` (no `path` → roots listing) and `GET /api/fs/browse?path=<abs>` → `BrowseResponse = { path: string | null; parent: string | null; roots: string[]; entries: { name: string; path: string }[]; warning: string | null }`. Hidden dirs (leading `.`) excluded; symlinked dirs excluded; files never listed; unreadable dir → empty entries + warning; `path` outside every root → 403 OUT_OF_SCOPE.

- [ ] **Step 1: Failing tests**

`packages/server/test/fs-browse.test.ts`:
```ts
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const home = mkdtempSync(join(tmpdir(), "lunor-home-"));
vi.mock("node:os", async (orig) => ({ ...(await orig<typeof import("node:os")>()), homedir: () => home }));

import { buildApp } from "../src/app.js";
const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

describe("fs/browse", () => {
  it("lists only visible subdirectories", async () => {
    mkdirSync(join(home, "projects"));
    mkdirSync(join(home, ".hidden"));
    writeFileSync(join(home, "file.txt"), "");
    const app = buildApp({ dbPath: tmpDb() });
    const res = await app.inject({ method: "GET", url: `/api/fs/browse?path=${encodeURIComponent(home)}` });
    expect(res.statusCode).toBe(200);
    expect(res.json().entries).toEqual([{ name: "projects", path: join(home, "projects") }]);
    expect(res.json().parent).toBe(null); // home is a root; cannot go above
  });
  it("no path returns roots", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const res = await app.inject({ method: "GET", url: "/api/fs/browse" });
    expect(res.json().roots).toContain(home);
    expect(res.json().path).toBe(null);
  });
  it("path outside roots is rejected", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const res = await app.inject({ method: "GET", url: "/api/fs/browse?path=/etc" });
    expect(res.statusCode).toBe(403);
  });
});
```

- [ ] **Step 2: Run, verify fail.**

- [ ] **Step 3: Implement**

Append to `packages/shared/src/index.ts`:
```ts
export const BrowseResponse = z.object({
  path: z.string().nullable(),
  parent: z.string().nullable(),
  roots: z.array(z.string()),
  entries: z.array(z.object({ name: z.string(), path: z.string() })),
  warning: z.string().nullable(),
});
export type BrowseResponseT = z.infer<typeof BrowseResponse>;
```

`packages/server/src/routes/fs-browse.ts`:
```ts
import type { FastifyInstance } from "fastify";
import { readdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, sep } from "node:path";
import type { BrowseResponseT } from "@lunor/shared";
import { ApiError } from "../app.js";
import { browseRoots, detectPlatform } from "../services/platform.js";

export async function fsBrowseRoutes(app: FastifyInstance) {
  app.get("/api/fs/browse", async (req): Promise<BrowseResponseT> => {
    const roots = browseRoots(detectPlatform(), homedir());
    const q = (req.query as { path?: string }).path;
    if (!q) return { path: null, parent: null, roots, entries: [], warning: null };

    let real: string;
    try {
      real = realpathSync(q);
    } catch {
      throw new ApiError(400, "NOT_A_DIRECTORY", `Cannot resolve: ${q}`);
    }
    const inScope = roots.some((r) => real === r || real.startsWith(r + sep));
    if (!inScope) throw new ApiError(403, "OUT_OF_SCOPE", "Path is outside browsable roots");

    let entries: BrowseResponseT["entries"] = [];
    let warning: string | null = null;
    try {
      entries = readdirSync(real, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.isSymbolicLink() && !d.name.startsWith("."))
        .map((d) => ({ name: d.name, path: join(real, d.name) }))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      warning = "Permission denied reading this folder";
    }
    const isRoot = roots.includes(real);
    return { path: real, parent: isRoot ? null : dirname(real), roots, entries, warning };
  });
}
```

Register in `app.ts`: `app.register(fsBrowseRoutes);`

- [ ] **Step 4: Run, verify pass.** **Step 5: Commit** - `git commit -am "feat(server): read-only fs browse endpoint for folder picker (FR12)"`

---

### Task 6: Web - toasts, folder picker, folder management

**Files:**
- Create: `packages/web/src/components/Toaster.tsx`, `packages/web/src/components/FolderPicker.tsx`, `packages/web/src/components/FolderManager.tsx`
- Modify: `packages/web/src/screens/Onboarding.tsx`, `packages/web/src/screens/Dashboard.tsx`, `packages/web/src/main.tsx`

**Interfaces:**
- Produces: `toast(message: string, kind?: "error" | "ok")` module-level function + `<Toaster />` mounted once in `main.tsx`; `<FolderPicker onSelect={(path) => void} onClose={() => void} />` modal; `<FolderManager />` panel (list folders, enable/disable toggle, remove, add via picker).
- Consumes: `/api/fs/browse` (Task 5), scan-folder CRUD (Phase 1).

- [ ] **Step 1: Toaster**

`packages/web/src/components/Toaster.tsx`:
```tsx
import { useEffect, useState } from "react";

type Toast = { id: number; message: string; kind: "error" | "ok" };
let push: ((t: Omit<Toast, "id">) => void) | null = null;
let nextId = 1;

export function toast(message: string, kind: "error" | "ok" = "error") {
  push?.({ message, kind });
}

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    push = (t) => {
      const id = nextId++;
      setToasts((prev) => [...prev, { ...t, id }]);
      setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 5000);
    };
    return () => { push = null; };
  }, []);
  return (
    <div className="fixed bottom-4 right-4 flex flex-col gap-2 z-50" role="status">
      {toasts.map((t) => (
        <div key={t.id} className="rounded-md px-4 py-2 text-sm shadow-lg"
          style={{
            background: "var(--surface-2)", border: "1px solid var(--border)",
            borderLeft: `3px solid ${t.kind === "error" ? "var(--danger)" : "var(--ok)"}`,
          }}>
          {t.message}
        </div>
      ))}
    </div>
  );
}
```

Mount in `main.tsx` inside the provider: `<App /><Toaster />` (wrap both in a fragment).

- [ ] **Step 2: FolderPicker**

`packages/web/src/components/FolderPicker.tsx`:
```tsx
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { BrowseResponseT } from "@lunor/shared";
import { api } from "../api/client.js";

export function FolderPicker(props: { onSelect: (path: string) => void; onClose: () => void }) {
  const [path, setPath] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const browse = useQuery({
    queryKey: ["fs-browse", path],
    queryFn: () => api<BrowseResponseT>(`/api/fs/browse${path ? `?path=${encodeURIComponent(path)}` : ""}`),
  });
  const d = browse.data;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.6)" }}
      onClick={props.onClose} onKeyDown={(e) => e.key === "Escape" && props.onClose()}>
      <div className="w-full max-w-lg rounded-xl p-4 flex flex-col gap-3"
        style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
        onClick={(e) => e.stopPropagation()}>
        <h2 className="font-semibold">Choose a Scan Folder</h2>
        <div className="font-mono text-xs truncate" style={{ color: "var(--text-2)" }}>{d?.path ?? "Locations"}</div>
        <ul className="max-h-72 overflow-y-auto text-sm font-mono">
          {d?.parent !== null && d?.path && (
            <li><button className="w-full text-left px-2 py-1.5 hover:underline" onClick={() => setPath(d.parent)}>..</button></li>
          )}
          {(d?.path === null ? d.roots.map((r) => ({ name: r, path: r })) : (d?.entries ?? [])).map((e) => (
            <li key={e.path}>
              <button className="w-full text-left px-2 py-1.5 rounded hover:bg-white/5" onClick={() => setPath(e.path)}>
                {e.name}/
              </button>
            </li>
          ))}
          {d?.warning && <li className="px-2 py-1.5" style={{ color: "var(--warn)" }}>{d.warning}</li>}
          {d && d.path !== null && d.entries.length === 0 && !d.warning && (
            <li className="px-2 py-1.5" style={{ color: "var(--text-2)" }}>No subfolders</li>
          )}
        </ul>
        <details>
          <summary className="text-xs cursor-pointer" style={{ color: "var(--text-2)" }}>Enter a path manually</summary>
          <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="/mnt/h/dev"
            className="mt-2 w-full rounded-md px-3 py-2 font-mono text-sm"
            style={{ background: "var(--bg)", border: "1px solid var(--border)" }} />
        </details>
        <div className="flex justify-end gap-2">
          <button onClick={props.onClose} className="rounded-md px-3 py-1.5 text-sm"
            style={{ border: "1px solid var(--border)" }}>Cancel</button>
          <button
            disabled={!manual && !d?.path}
            onClick={() => props.onSelect(manual || d!.path!)}
            className="rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-40"
            style={{ background: "var(--accent)", color: "var(--bg)" }}>
            Use this folder
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: FolderManager (UX-13)**

`packages/web/src/components/FolderManager.tsx`:
```tsx
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ScanFolderT } from "@lunor/shared";
import { api } from "../api/client.js";
import { toast } from "./Toaster.js";
import { FolderPicker } from "./FolderPicker.js";

export function FolderManager(props: { onClose: () => void }) {
  const qc = useQueryClient();
  const [picking, setPicking] = useState(false);
  const folders = useQuery({ queryKey: ["scan-folders"], queryFn: () => api<ScanFolderT[]>("/api/scan-folders") });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["scan-folders"] });

  const add = useMutation({
    mutationFn: (path: string) => api("/api/scan-folders", { method: "POST", body: JSON.stringify({ path }) }),
    onSuccess: invalidate, onError: (e) => toast(e.message),
  });
  const patch = useMutation({
    mutationFn: (f: { id: string; isEnabled: boolean }) =>
      api(`/api/scan-folders/${f.id}`, { method: "PATCH", body: JSON.stringify({ isEnabled: f.isEnabled }) }),
    onSuccess: invalidate, onError: (e) => toast(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/scan-folders/${id}`, { method: "DELETE" }),
    onSuccess: invalidate, onError: (e) => toast(e.message),
  });

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.6)" }}
      onClick={props.onClose}>
      <div className="w-full max-w-xl rounded-xl p-4 flex flex-col gap-3"
        style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Scan Folders</h2>
          <button onClick={() => setPicking(true)} className="rounded-md px-3 py-1.5 text-sm font-medium"
            style={{ background: "var(--accent)", color: "var(--bg)" }}>Add Folder</button>
        </div>
        <ul className="text-sm">
          {(folders.data ?? []).map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-2" style={{ borderBottom: "1px solid var(--border)" }}>
              <span className="font-mono text-xs flex-1 truncate">{f.path}</span>
              <span className="text-xs" style={{ color: "var(--text-2)" }}>{f.repoCount} repos</span>
              <label className="text-xs flex items-center gap-1">
                <input type="checkbox" checked={f.isEnabled}
                  onChange={(e) => patch.mutate({ id: f.id, isEnabled: e.target.checked })} />
                enabled
              </label>
              <button onClick={() => { if (confirm(`Remove ${f.path} and its repos from the index? Nothing on disk is touched.`)) remove.mutate(f.id); }}
                className="text-xs underline" style={{ color: "var(--danger)" }}>Remove</button>
            </li>
          ))}
        </ul>
        <button onClick={props.onClose} className="self-end rounded-md px-3 py-1.5 text-sm"
          style={{ border: "1px solid var(--border)" }}>Close</button>
      </div>
      {picking && <FolderPicker onClose={() => setPicking(false)}
        onSelect={(p) => { add.mutate(p); setPicking(false); }} />}
    </div>
  );
}
```

- [ ] **Step 4: Onboarding uses the picker**

In `Onboarding.tsx`: replace the manual `<form>` with a "Choose Folder" button opening `<FolderPicker>`; on select, run the existing `add` mutation. Keep the added-folders list and Start Scan button. Errors go through `toast()` as well as the inline message.

- [ ] **Step 5: Verify manually** - picker navigates from Locations → home → subfolders, `..` works, manual path fallback works, permission-denied folder shows notice; FolderManager add/disable/remove reflected in dashboard after rescan.

- [ ] **Step 6: Typecheck, build, commit** - `pnpm typecheck && pnpm --filter @lunor/web build` then `git commit -am "feat(web): folder picker, folder manager, toasts (FR12, UX-1, UX-6, UX-13)"`

---

### Task 7: Web - row actions and UX debt sweep

**Files:**
- Modify: `packages/web/src/screens/Dashboard.tsx`, `packages/web/src/App.tsx`, `packages/web/src/components/ScanStrip.tsx`, `packages/server/src/cli.ts`

**Interfaces:**
- Consumes: action routes (Task 4), `toast` (Task 6).

- [ ] **Step 1: Row actions**

In `Dashboard.tsx`, per row add (visible on row hover/focus-within, per design.md):
```tsx
function RowActions({ repoId }: { repoId: string }) {
  const run = (suffix: string) => () =>
    api(`/api/repos/${repoId}/${suffix}`, { method: "POST" }).catch((e) => toast(e.message));
  const btn = "rounded px-2 py-1 text-xs";
  const style = { border: "1px solid var(--border)", background: "var(--surface-2)" };
  return (
    <span className="hidden group-hover:inline-flex group-focus-within:inline-flex gap-1">
      <button className={btn} style={style} onClick={run("open-vscode")}>Code</button>
      <button className={btn} style={style} onClick={run("open-terminal")}>Term</button>
      <button className={btn} style={style} onClick={run("open-file-manager")}>Files</button>
    </span>
  );
}
```
Add `group` class to each `<li>`; disable actions when `r.isMissing`.

- [ ] **Step 2: UX debt fixes, each verified in browser**

1. UX-2 - `App.tsx` loading: render header skeleton + three shimmer rows instead of `null`.
2. UX-3 - `Dashboard.tsx`: `refetchInterval` on the repos query becomes `scanActive ? 2000 : false` (read scan state from the `["scan-status"]` query); add `refetchOnWindowFocus: true`.
3. UX-4 - Scan All button: `disabled={scanActive}`, label `Scanning…` while active.
4. UX-5 - `App.tsx` routing: show `Dashboard` only when `folders.some(f => f.lastScannedAt !== null)`; otherwise `Onboarding` (which now lists already-added folders from the server instead of local state).
5. UX-8 interim - `fmtSize(null)` → `"—"` and the cell gets `title="Size is calculated during the cleanup scan (Phase 3)"`.
6. UX-10 - add a modified column: `rel(r.lastModifiedAt)` helper (`<60 min → "just now"/"Xm ago"`, hours, days), `title` = ISO string.
7. UX-11 - `ScanStrip.tsx` cancel: `qc.invalidateQueries({ queryKey: ["scan-status"] }); qc.invalidateQueries({ queryKey: ["repos"] });`
8. UX-12 - `cli.ts` `main()`: wrap `app.listen` in try/catch; on `code === "EADDRINUSE"` print `Port ${opts.port} is already in use. Try: lunor --port ${opts.port + 1}` and `process.exit(1)`.

The `rel` helper:
```tsx
function rel(iso: string | null) {
  if (!iso) return "";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  return `${Math.floor(mins / 1440)}d ago`;
}
```

- [ ] **Step 3: Verify** - `pnpm typecheck && pnpm --filter @lunor/server test && pnpm --filter @lunor/web build`; manual pass over each of the eight fixes.

- [ ] **Step 4: Commit** - `git commit -am "feat(web): row open actions; fix UX-2,3,4,5,8,10,11,12"`

---

### Task 8: Phase 2 gate

- [ ] **Step 1: Extend smoke test** - in `packages/server/test/smoke.test.ts`, after the existing flow add: fetch `POST {base}/api/repos/{id}/open-vscode` with the launcher mocked (import pattern from Task 4's test) → expect 200 and `openCount` 1; `GET {base}/api/fs/browse` → expect roots array.
- [ ] **Step 2: Full gate** - `pnpm --filter @lunor/web build && pnpm --filter @lunor/server test && pnpm typecheck && pnpm lint` → all green.
- [ ] **Step 3: Manual** - `lunor` dev run: open a real repo in VS Code and terminal from the UI, watch openCount/lastOpened update; add a folder via picker only (no typing); kill port test (`lunor` twice) shows the friendly message.
- [ ] **Step 4: Commit** - `git commit -am "test: phase 2 gate"`. Update `docs/lunor-ux-debt.md`: mark UX-1..6, 8(interim), 10..13 shipped.

## Phase 2 exit criteria

PRD Section 26 criteria 8, 9 satisfied; FR6 (minus copy actions - frontend-only, land with side panel in Phase 4), FR11 partially (open tracking), FR12 fully.
