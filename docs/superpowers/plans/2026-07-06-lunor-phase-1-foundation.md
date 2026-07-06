# Lunor Phase 1: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A running `lunor` CLI that serves an API + SPA on localhost:3333, lets the user add scan folders, discovers git repos inside them, and lists them in the browser.

**Architecture:** pnpm monorepo with three packages: `shared` (zod contracts), `server` (Fastify 5 + better-sqlite3 + Drizzle, scanner service, in-process scan job queue), `web` (Vite + React SPA served statically by the server in production). All mutations go through ID-based routes; the scanner walks only enabled scan folders, never follows symlinks, never descends into `.git` or skip-listed folders.

**Tech Stack:** Node 22 LTS, TypeScript 5 strict, Fastify 5, better-sqlite3 11, Drizzle ORM, zod, Vite 6, React 19, Tailwind CSS 4, TanStack Query 5, Vitest 3.

## Global Constraints

- Server binds `127.0.0.1` only; default port `3333`.
- No `child_process.exec` / no `shell: true` anywhere. (Phase 1 spawns no processes at all except `git` in later phases.)
- Frontend sends IDs, never filesystem paths, for any action (folder creation is the one path-input endpoint and is validated server-side).
- All timestamps ISO 8601 UTC strings; IDs are UUIDv7 (`uuidv7` npm package).
- UI vocabulary: "Scan Folder" (never "selected folder" / "root" in copy) - see `docs/design.md` Section 1.
- Dark theme only; tokens from `docs/design.md` Section 3.
- Commit after every green test cycle. Do not add co-author lines to commits.
- DB file default: `~/.config/lunor/lunor.db`; tests always pass an explicit temp path.

---

## File Structure (created in this phase)

```txt
package.json                      # workspace root, scripts
pnpm-workspace.yaml
tsconfig.base.json
biome.json
packages/shared/src/index.ts      # zod schemas + inferred types
packages/server/src/db/schema.ts  # drizzle tables
packages/server/src/db/index.ts   # connection + migration runner
packages/server/src/app.ts        # buildApp(): Fastify instance
packages/server/src/routes/scan-folders.ts
packages/server/src/routes/repos.ts
packages/server/src/routes/scans.ts
packages/server/src/services/scanner.ts
packages/server/src/services/scan-queue.ts
packages/server/src/cli.ts        # lunor bin entry
packages/server/test/*.test.ts
packages/web/…                    # Vite app: onboarding + dashboard list
```

---

### Task 1: Workspace scaffold

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `biome.json`
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/index.ts`
- Create: `packages/server/package.json`, `packages/server/tsconfig.json`, `packages/server/vitest.config.ts`

**Interfaces:**
- Produces: workspace where `pnpm -r typecheck` and `pnpm --filter @lunor/server test` run.

- [x] **Step 1: Root files**

`package.json`:
```json
{
  "name": "lunor-workspace",
  "private": true,
  "scripts": {
    "typecheck": "pnpm -r typecheck",
    "test": "pnpm -r test",
    "lint": "biome check ."
  },
  "devDependencies": { "@biomejs/biome": "^1.9.4", "typescript": "^5.6.0" },
  "packageManager": "pnpm@9.15.0"
}
```

`pnpm-workspace.yaml`:
```yaml
packages:
  - packages/*
```

`tsconfig.base.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022", "module": "NodeNext", "moduleResolution": "NodeNext",
    "strict": true, "skipLibCheck": true, "declaration": true,
    "noUncheckedIndexedAccess": true, "forceConsistentCasingInFileNames": true
  }
}
```

`biome.json`:
```json
{ "formatter": { "indentStyle": "space", "indentWidth": 2 }, "linter": { "enabled": true } }
```

- [x] **Step 2: shared package**

`packages/shared/package.json`:
```json
{
  "name": "@lunor/shared", "version": "0.0.0", "type": "module",
  "main": "src/index.ts", "types": "src/index.ts",
  "scripts": { "typecheck": "tsc --noEmit" },
  "dependencies": { "zod": "^3.23.8" }
}
```

`packages/shared/tsconfig.json`:
```json
{ "extends": "../../tsconfig.base.json", "include": ["src"] }
```

`packages/shared/src/index.ts`:
```ts
export {};
```

- [x] **Step 3: server package**

`packages/server/package.json`:
```json
{
  "name": "@lunor/server", "version": "0.0.0", "type": "module",
  "bin": { "lunor": "dist/cli.js" },
  "scripts": { "typecheck": "tsc --noEmit", "test": "vitest run", "dev": "tsx src/cli.ts" },
  "dependencies": {
    "@lunor/shared": "workspace:*",
    "fastify": "^5.1.0", "@fastify/static": "^8.0.0",
    "better-sqlite3": "^11.6.0", "drizzle-orm": "^0.36.4",
    "zod": "^3.23.8", "uuidv7": "^1.0.2", "open": "^10.1.0"
  },
  "devDependencies": { "@types/better-sqlite3": "^7.6.11", "@types/node": "^22.9.0", "tsx": "^4.19.0", "vitest": "^3.0.0", "drizzle-kit": "^0.28.0", "tsup": "^8.3.0" }
}
```

`packages/server/tsconfig.json`:
```json
{ "extends": "../../tsconfig.base.json", "include": ["src", "test"] }
```

`packages/server/vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";
export default defineConfig({ test: { environment: "node" } });
```

- [x] **Step 4: Verify**

Run: `pnpm install && pnpm typecheck`
Expected: both packages typecheck with no errors.

- [x] **Step 5: Commit**

```bash
git add -A && git commit -m "chore: scaffold pnpm workspace (shared, server)"
```

---

### Task 2: Database schema and connection

**Files:**
- Create: `packages/server/src/db/schema.ts`, `packages/server/src/db/index.ts`
- Test: `packages/server/test/db.test.ts`

**Interfaces:**
- Produces: `openDb(path: string): { db: BetterSQLite3Database; sqlite: Database }` from `src/db/index.ts`; drizzle tables `scanFolders`, `repos`, `dependencyFolders`, `repoEvents`, `settings` from `src/db/schema.ts`.

- [x] **Step 1: Failing test**

`packages/server/test/db.test.ts`:
```ts
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "../src/db/index.js";

describe("openDb", () => {
  it("creates all tables in a fresh db file", () => {
    const dir = mkdtempSync(join(tmpdir(), "lunor-"));
    const { sqlite } = openDb(join(dir, "test.db"));
    const names = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
      .map((r: any) => r.name);
    expect(names).toEqual(
      expect.arrayContaining(["scan_folders", "repos", "dependency_folders", "repo_events", "settings"]),
    );
  });
});
```

- [x] **Step 2: Run, verify fail**

Run: `pnpm --filter @lunor/server test`
Expected: FAIL - cannot find `../src/db/index.js`.

- [x] **Step 3: Implement schema**

`packages/server/src/db/schema.ts`:
```ts
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const scanFolders = sqliteTable("scan_folders", {
  id: text("id").primaryKey(),
  path: text("path").notNull().unique(),
  isEnabled: integer("is_enabled").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  lastScannedAt: text("last_scanned_at"),
});

export const repos = sqliteTable("repos", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  path: text("path").notNull().unique(),
  scanFolderId: text("scan_folder_id").references(() => scanFolders.id),
  remoteUrl: text("remote_url"),
  currentBranch: text("current_branch"),
  gitStatus: text("git_status").notNull().default("unknown"),
  lastModifiedAt: text("last_modified_at"),
  lastOpenedAt: text("last_opened_at"),
  openCount: integer("open_count").notNull().default(0),
  sizeBytes: integer("size_bytes"),
  depsSizeBytes: integer("deps_size_bytes"),
  note: text("note"),
  summary: text("summary"),
  stackMarkers: text("stack_markers").notNull().default("[]"),
  isPinned: integer("is_pinned").notNull().default(0),
  isArchived: integer("is_archived").notNull().default(0),
  isMissing: integer("is_missing").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const dependencyFolders = sqliteTable("dependency_folders", {
  id: text("id").primaryKey(),
  repoId: text("repo_id").notNull().references(() => repos.id),
  path: text("path").notNull(),
  type: text("type").notNull(),
  sizeBytes: integer("size_bytes"),
  lastSeenAt: text("last_seen_at").notNull(),
});

export const repoEvents = sqliteTable("repo_events", {
  id: text("id").primaryKey(),
  repoId: text("repo_id").notNull().references(() => repos.id),
  eventType: text("event_type").notNull(),
  metadataJson: text("metadata_json"),
  createdAt: text("created_at").notNull(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});
```

Note: `sizeBytes` / `depsSizeBytes` are nullable on purpose - `NULL` means "not yet calculated" and renders as the shimmer, never `0 B` (design.md Section 1).

- [x] **Step 4: Implement connection**

`packages/server/src/db/index.ts`:
```ts
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import * as schema from "./schema.js";

const DDL = `
CREATE TABLE IF NOT EXISTS scan_folders (
  id TEXT PRIMARY KEY, path TEXT NOT NULL UNIQUE, is_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_scanned_at TEXT);
CREATE TABLE IF NOT EXISTS repos (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL UNIQUE,
  scan_folder_id TEXT REFERENCES scan_folders(id),
  remote_url TEXT, current_branch TEXT, git_status TEXT NOT NULL DEFAULT 'unknown',
  last_modified_at TEXT, last_opened_at TEXT, open_count INTEGER NOT NULL DEFAULT 0,
  size_bytes INTEGER, deps_size_bytes INTEGER, note TEXT, summary TEXT,
  stack_markers TEXT NOT NULL DEFAULT '[]',
  is_pinned INTEGER NOT NULL DEFAULT 0, is_archived INTEGER NOT NULL DEFAULT 0,
  is_missing INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dependency_folders (
  id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repos(id),
  path TEXT NOT NULL, type TEXT NOT NULL, size_bytes INTEGER, last_seen_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS repo_events (
  id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repos(id),
  event_type TEXT NOT NULL, metadata_json TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_repos_scan_folder ON repos(scan_folder_id);
CREATE INDEX IF NOT EXISTS idx_repos_last_opened ON repos(last_opened_at);
CREATE INDEX IF NOT EXISTS idx_dep_folders_repo ON dependency_folders(repo_id);
CREATE INDEX IF NOT EXISTS idx_events_repo ON repo_events(repo_id, created_at);
`;

export function openDb(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(DDL);
  const db = drizzle(sqlite, { schema });
  return { db, sqlite };
}
export type Db = ReturnType<typeof openDb>["db"];
```

(Plain-SQL DDL now; switch to drizzle-kit migrations when the first post-release schema change happens. FTS5 search lands in Phase 4.)

- [x] **Step 5: Run, verify pass**

Run: `pnpm --filter @lunor/server test`
Expected: PASS.

- [x] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(server): sqlite schema and connection"
```

---

### Task 3: Shared API contracts

**Files:**
- Modify: `packages/shared/src/index.ts`
- Test: `packages/server/test/contracts.test.ts`

**Interfaces:**
- Produces (from `@lunor/shared`): `ScanFolder`, `Repo`, `ScanStatus` zod schemas + types; `CreateScanFolderBody = { path: string }`; `UpdateScanFolderBody = { isEnabled?: boolean }`; `ErrorEnvelope = { error: { code: string; message: string; hint?: string } }`.

- [ ] **Step 1: Failing test**

`packages/server/test/contracts.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { CreateScanFolderBody, ScanFolder } from "@lunor/shared";

describe("contracts", () => {
  it("rejects a relative path", () => {
    expect(CreateScanFolderBody.safeParse({ path: "projects" }).success).toBe(false);
  });
  it("accepts an absolute path", () => {
    expect(CreateScanFolderBody.safeParse({ path: "/home/x/projects" }).success).toBe(true);
  });
  it("parses a scan folder row", () => {
    expect(
      ScanFolder.safeParse({
        id: "0192aaaa-aaaa-7aaa-aaaa-aaaaaaaaaaaa", path: "/p", isEnabled: true,
        createdAt: "2026-07-06T00:00:00Z", updatedAt: "2026-07-06T00:00:00Z",
        lastScannedAt: null, repoCount: 0,
      }).success,
    ).toBe(true);
  });
});
```

- [ ] **Step 2: Run, verify fail** - `pnpm --filter @lunor/server test` → FAIL (no exports).

- [ ] **Step 3: Implement**

`packages/shared/src/index.ts`:
```ts
import { z } from "zod";

const isAbsolute = (p: string) => p.startsWith("/") || /^[A-Za-z]:[\\/]/.test(p);

export const CreateScanFolderBody = z.object({
  path: z.string().min(1).refine(isAbsolute, "path must be absolute"),
});
export const UpdateScanFolderBody = z.object({ isEnabled: z.boolean().optional() });

export const ScanFolder = z.object({
  id: z.string(), path: z.string(), isEnabled: z.boolean(),
  createdAt: z.string(), updatedAt: z.string(),
  lastScannedAt: z.string().nullable(), repoCount: z.number(),
});

export const Repo = z.object({
  id: z.string(), name: z.string(), path: z.string(),
  scanFolderId: z.string().nullable(),
  remoteUrl: z.string().nullable(), currentBranch: z.string().nullable(),
  gitStatus: z.enum(["clean", "dirty", "unknown"]),
  lastModifiedAt: z.string().nullable(), lastOpenedAt: z.string().nullable(),
  openCount: z.number(), sizeBytes: z.number().nullable(), depsSizeBytes: z.number().nullable(),
  note: z.string().nullable(), stackMarkers: z.array(z.string()),
  isPinned: z.boolean(), isArchived: z.boolean(), isMissing: z.boolean(),
});

export const ScanStatus = z.object({
  state: z.enum(["idle", "queued", "discovering", "sizing", "done", "cancelled", "failed"]),
  foldersWalked: z.number(), reposFound: z.number(),
  startedAt: z.string().nullable(), error: z.string().nullable(),
});

export const ErrorEnvelope = z.object({
  error: z.object({ code: z.string(), message: z.string(), hint: z.string().optional() }),
});

export type ScanFolderT = z.infer<typeof ScanFolder>;
export type RepoT = z.infer<typeof Repo>;
export type ScanStatusT = z.infer<typeof ScanStatus>;
```

- [ ] **Step 4: Run, verify pass** - `pnpm --filter @lunor/server test` → PASS.

- [ ] **Step 5: Commit** - `git add -A && git commit -m "feat(shared): zod API contracts"`

---

### Task 4: Fastify app skeleton with error envelope

**Files:**
- Create: `packages/server/src/app.ts`
- Test: `packages/server/test/app.test.ts`

**Interfaces:**
- Produces: `buildApp(opts: { dbPath: string }): FastifyInstance` with decorations `app.db` (drizzle) and `app.sqlite`; uniform error envelope; `GET /api/health` → `{ ok: true }`.
- Consumes: `openDb` (Task 2).

- [ ] **Step 1: Failing test**

`packages/server/test/app.test.ts`:
```ts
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
```

- [ ] **Step 2: Run, verify fail** → FAIL (no `app.ts`).

- [ ] **Step 3: Implement**

`packages/server/src/app.ts`:
```ts
import Fastify from "fastify";
import { openDb, type Db } from "./db/index.js";

declare module "fastify" {
  interface FastifyInstance {
    db: Db;
    sqlite: import("better-sqlite3").Database;
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public hint?: string,
  ) {
    super(message);
  }
}

export function buildApp(opts: { dbPath: string }) {
  const app = Fastify({ logger: false });
  const { db, sqlite } = openDb(opts.dbPath);
  app.decorate("db", db);
  app.decorate("sqlite", sqlite);

  app.get("/api/health", async () => ({ ok: true }));

  app.setNotFoundHandler((_req, reply) =>
    reply.status(404).send({ error: { code: "NOT_FOUND", message: "Route not found" } }),
  );
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ApiError)
      return reply.status(err.status).send({ error: { code: err.code, message: err.message, hint: err.hint } });
    if ((err as any).validation)
      return reply.status(400).send({ error: { code: "VALIDATION", message: err.message } });
    return reply.status(500).send({ error: { code: "INTERNAL", message: "Internal error" } });
  });
  return app;
}
```

- [ ] **Step 4: Run, verify pass** → PASS.

- [ ] **Step 5: Commit** - `git commit -am "feat(server): fastify app skeleton with error envelope"`

---

### Task 5: Scan Folder CRUD routes

**Files:**
- Create: `packages/server/src/routes/scan-folders.ts`
- Modify: `packages/server/src/app.ts` (register route plugin)
- Test: `packages/server/test/scan-folders.test.ts`

**Interfaces:**
- Produces: `GET /api/scan-folders` → `ScanFolderT[]`; `POST /api/scan-folders` (body `CreateScanFolderBody`, 201 or 409 DUPLICATE / 400 NOT_A_DIRECTORY); `PATCH /api/scan-folders/:id` (body `UpdateScanFolderBody`); `DELETE /api/scan-folders/:id` (also detaches its repos).
- Consumes: `ApiError`, `buildApp` decorations (Task 4); contracts (Task 3).

- [ ] **Step 1: Failing tests**

`packages/server/test/scan-folders.test.ts`:
```ts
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
    const post = await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: dir } });
    expect(post.statusCode).toBe(201);
    const list = await app.inject({ method: "GET", url: "/api/scan-folders" });
    expect(list.json()).toHaveLength(1);
    expect(list.json()[0].path).toBe(dir);
    expect(list.json()[0].isEnabled).toBe(true);
  });
  it("rejects a non-existent directory", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const res = await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: "/does/not/exist-xyz" } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("NOT_A_DIRECTORY");
  });
  it("rejects a duplicate path", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const dir = tmpDir();
    await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: dir } });
    const dup = await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: dir } });
    expect(dup.statusCode).toBe(409);
  });
  it("disables via PATCH and deletes", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const dir = tmpDir();
    const created = (await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: dir } })).json();
    const patch = await app.inject({ method: "PATCH", url: `/api/scan-folders/${created.id}`, payload: { isEnabled: false } });
    expect(patch.json().isEnabled).toBe(false);
    const del = await app.inject({ method: "DELETE", url: `/api/scan-folders/${created.id}` });
    expect(del.statusCode).toBe(204);
  });
});
```

- [ ] **Step 2: Run, verify fail** → FAIL (404s).

- [ ] **Step 3: Implement**

`packages/server/src/routes/scan-folders.ts`:
```ts
import type { FastifyInstance } from "fastify";
import { count, eq } from "drizzle-orm";
import { statSync, realpathSync } from "node:fs";
import { uuidv7 } from "uuidv7";
import { CreateScanFolderBody, UpdateScanFolderBody } from "@lunor/shared";
import { ApiError } from "../app.js";
import { repos, scanFolders } from "../db/schema.js";

const now = () => new Date().toISOString();

function toDto(row: typeof scanFolders.$inferSelect, repoCount: number) {
  return {
    id: row.id, path: row.path, isEnabled: row.isEnabled === 1,
    createdAt: row.createdAt, updatedAt: row.updatedAt,
    lastScannedAt: row.lastScannedAt ?? null, repoCount,
  };
}

export async function scanFolderRoutes(app: FastifyInstance) {
  app.get("/api/scan-folders", async () => {
    const rows = app.db.select().from(scanFolders).all();
    return rows.map((r) => {
      const [c] = app.db.select({ n: count() }).from(repos).where(eq(repos.scanFolderId, r.id)).all();
      return toDto(r, c?.n ?? 0);
    });
  });

  app.post("/api/scan-folders", async (req, reply) => {
    const body = CreateScanFolderBody.parse(req.body);
    let real: string;
    try {
      real = realpathSync(body.path);
      if (!statSync(real).isDirectory()) throw new Error();
    } catch {
      throw new ApiError(400, "NOT_A_DIRECTORY", `Not a readable directory: ${body.path}`);
    }
    const existing = app.db.select().from(scanFolders).where(eq(scanFolders.path, real)).all();
    if (existing.length > 0) throw new ApiError(409, "DUPLICATE", "Folder already added");
    const row = { id: uuidv7(), path: real, isEnabled: 1, createdAt: now(), updatedAt: now(), lastScannedAt: null };
    app.db.insert(scanFolders).values(row).run();
    return reply.status(201).send(toDto(row, 0));
  });

  app.patch("/api/scan-folders/:id", async (req) => {
    const { id } = req.params as { id: string };
    const body = UpdateScanFolderBody.parse(req.body);
    const row = app.db.select().from(scanFolders).where(eq(scanFolders.id, id)).get();
    if (!row) throw new ApiError(404, "NOT_FOUND", "Scan folder not found");
    if (body.isEnabled !== undefined)
      app.db.update(scanFolders).set({ isEnabled: body.isEnabled ? 1 : 0, updatedAt: now() }).where(eq(scanFolders.id, id)).run();
    const updated = app.db.select().from(scanFolders).where(eq(scanFolders.id, id)).get()!;
    const [c] = app.db.select({ n: count() }).from(repos).where(eq(repos.scanFolderId, id)).all();
    return toDto(updated, c?.n ?? 0);
  });

  app.delete("/api/scan-folders/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = app.db.select().from(scanFolders).where(eq(scanFolders.id, id)).get();
    if (!row) throw new ApiError(404, "NOT_FOUND", "Scan folder not found");
    app.db.update(repos).set({ scanFolderId: null }).where(eq(repos.scanFolderId, id)).run();
    app.db.delete(scanFolders).where(eq(scanFolders.id, id)).run();
    return reply.status(204).send();
  });
}
```

In `app.ts`, after the health route add:
```ts
import { scanFolderRoutes } from "./routes/scan-folders.js";
// inside buildApp, before returning:
app.register(scanFolderRoutes);
```
And extend the error handler's zod case:
```ts
import { ZodError } from "zod";
// first line of setErrorHandler callback:
if (err instanceof ZodError)
  return reply.status(400).send({ error: { code: "VALIDATION", message: err.issues[0]?.message ?? "Invalid body" } });
```

Detached repos (scanFolderId null) are excluded from `GET /api/repos` by Task 7's query - the dashboard never shows repos whose scan folder was removed (PRD Section 8).

- [ ] **Step 4: Run, verify pass** → PASS (all 4 tests).

- [ ] **Step 5: Commit** - `git commit -am "feat(server): scan folder CRUD with path validation"`

---

### Task 6: Scanner discovery service

**Files:**
- Create: `packages/server/src/services/scanner.ts`
- Test: `packages/server/test/scanner.test.ts`

**Interfaces:**
- Produces: `discoverRepos(root: string, opts?: { maxDepth?: number; ignore?: string[]; shouldCancel?: () => boolean }): Promise<{ repos: DiscoveredRepo[]; warnings: string[] }>` where `DiscoveredRepo = { path: string; name: string; stackMarkers: string[]; lastModifiedAt: string }`.
- Pure filesystem logic - no DB. The queue (Task 7) persists results.

- [ ] **Step 1: Failing tests**

`packages/server/test/scanner.test.ts`:
```ts
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { discoverRepos } from "../src/services/scanner.js";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "lunor-scan-"));
  // repo A: node project
  mkdirSync(join(root, "app-a", ".git"), { recursive: true });
  writeFileSync(join(root, "app-a", "package.json"), "{}");
  // repo B nested two levels down: python
  mkdirSync(join(root, "work", "app-b", ".git"), { recursive: true });
  writeFileSync(join(root, "work", "app-b", "pyproject.toml"), "");
  // not a repo
  mkdirSync(join(root, "notes"));
  // nested repo inside repo A must NOT be found (D8)
  mkdirSync(join(root, "app-a", "vendor-x", ".git"), { recursive: true });
  // repo inside node_modules must NOT be found (skip list)
  mkdirSync(join(root, "node_modules", "dep", ".git"), { recursive: true });
  return root;
}

describe("discoverRepos", () => {
  it("finds git repos, skips nested and skip-listed, detects markers", async () => {
    const root = fixture();
    const { repos } = await discoverRepos(root);
    const paths = repos.map((r) => r.path).sort();
    expect(paths).toEqual([join(root, "app-a"), join(root, "work", "app-b")]);
    expect(repos.find((r) => r.name === "app-a")?.stackMarkers).toEqual(["node"]);
    expect(repos.find((r) => r.name === "app-b")?.stackMarkers).toEqual(["python"]);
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
```

- [ ] **Step 2: Run, verify fail** → FAIL.

- [ ] **Step 3: Implement**

`packages/server/src/services/scanner.ts`:
```ts
import { opendir, stat } from "node:fs/promises";
import { basename, join } from "node:path";

export type DiscoveredRepo = {
  path: string;
  name: string;
  stackMarkers: string[];
  lastModifiedAt: string;
};

const SKIP = new Set([
  "node_modules", ".venv", "venv", ".next", "dist", "build",
  "target", ".git", ".cache", "__pycache__",
]);

const MARKERS: Record<string, string> = {
  "package.json": "node", "pyproject.toml": "python", "requirements.txt": "python",
  "Cargo.toml": "rust", "go.mod": "go", "pom.xml": "java", "build.gradle": "java",
  Gemfile: "ruby", "composer.json": "php",
};

async function detectMarkers(repoPath: string): Promise<string[]> {
  const found = new Set<string>();
  for (const [file, marker] of Object.entries(MARKERS)) {
    try {
      await stat(join(repoPath, file));
      found.add(marker);
    } catch {}
  }
  return [...found].sort();
}

export async function discoverRepos(
  root: string,
  opts: { maxDepth?: number; ignore?: string[]; shouldCancel?: () => boolean } = {},
) {
  const maxDepth = opts.maxDepth ?? 6;
  const ignore = new Set([...SKIP, ...(opts.ignore ?? [])]);
  const repos: DiscoveredRepo[] = [];
  const warnings: string[] = [];
  const queue: Array<{ dir: string; depth: number }> = [{ dir: root, depth: 0 }];

  while (queue.length > 0) {
    if (opts.shouldCancel?.()) break;
    const { dir, depth } = queue.shift()!;
    let entries;
    try {
      entries = await opendir(dir);
    } catch (e) {
      warnings.push(`Cannot read ${dir}: ${(e as Error).message}`);
      continue;
    }
    const subdirs: string[] = [];
    let isRepo = false;
    for await (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      if (entry.name === ".git") isRepo = true;
      else if (!ignore.has(entry.name)) subdirs.push(join(dir, entry.name));
    }
    if (isRepo) {
      const s = await stat(dir);
      repos.push({
        path: dir, name: basename(dir),
        stackMarkers: await detectMarkers(dir),
        lastModifiedAt: s.mtime.toISOString(),
      });
      continue; // never descend into a repo (D8)
    }
    if (depth < maxDepth) for (const d of subdirs) queue.push({ dir: d, depth: depth + 1 });
  }
  return { repos, warnings };
}
```

- [ ] **Step 4: Run, verify pass** → PASS (3 tests).

- [ ] **Step 5: Commit** - `git commit -am "feat(server): repo discovery scanner (BFS, symlink-safe, marker detection)"`

---

### Task 7: Scan queue, scan routes, repo list route

**Files:**
- Create: `packages/server/src/services/scan-queue.ts`, `packages/server/src/routes/scans.ts`, `packages/server/src/routes/repos.ts`
- Modify: `packages/server/src/app.ts` (register plugins, decorate queue)
- Test: `packages/server/test/scans.test.ts`

**Interfaces:**
- Produces: `ScanQueue` class - `enqueue(folderIds: string[] | "all"): void`, `status(): ScanStatusT`, `cancel(): void`, `onIdle(): Promise<void>` (test helper). Routes: `POST /api/scan-folders/:id/scan` → 202, `POST /api/scan-folders/scan-all` → 202, `GET /api/scans/current` → `ScanStatusT`, `POST /api/scans/cancel` → 202, `GET /api/repos` → `RepoT[]` (excludes `scanFolderId IS NULL`), upserts by repo path, marks vanished repos `isMissing`.
- Consumes: `discoverRepos` (Task 6), schema (Task 2), `ApiError` (Task 4).

- [ ] **Step 1: Failing tests**

`packages/server/test/scans.test.ts`:
```ts
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), "lunor-scan-"));
  mkdirSync(join(root, "repo-1", ".git"), { recursive: true });
  mkdirSync(join(root, "repo-2", ".git"), { recursive: true });
  return root;
}

describe("scans", () => {
  it("scan-all discovers repos into the db", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const root = fixtureRoot();
    await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: root } });
    const res = await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    expect(res.statusCode).toBe(202);
    await app.scanQueue.onIdle();
    const repos = (await app.inject({ method: "GET", url: "/api/repos" })).json();
    expect(repos.map((r: any) => r.name).sort()).toEqual(["repo-1", "repo-2"]);
    expect((await app.inject({ method: "GET", url: "/api/scans/current" })).json().state).toBe("done");
  });
  it("rescan marks vanished repo as missing, does not delete it", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const root = fixtureRoot();
    await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: root } });
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();
    rmSync(join(root, "repo-2"), { recursive: true });
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();
    const repos = (await app.inject({ method: "GET", url: "/api/repos" })).json();
    const gone = repos.find((r: any) => r.name === "repo-2");
    expect(gone.isMissing).toBe(true);
  });
  it("disabled folder is not scanned", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const root = fixtureRoot();
    const created = (await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: root } })).json();
    await app.inject({ method: "PATCH", url: `/api/scan-folders/${created.id}`, payload: { isEnabled: false } });
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();
    expect((await app.inject({ method: "GET", url: "/api/repos" })).json()).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run, verify fail** → FAIL.

- [ ] **Step 3: Implement queue**

`packages/server/src/services/scan-queue.ts`:
```ts
import { and, eq, inArray } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import type { ScanStatusT } from "@lunor/shared";
import type { Db } from "../db/index.js";
import { repos, scanFolders } from "../db/schema.js";
import { discoverRepos } from "./scanner.js";

const now = () => new Date().toISOString();

export class ScanQueue {
  private state: ScanStatusT = { state: "idle", foldersWalked: 0, reposFound: 0, startedAt: null, error: null };
  private cancelled = false;
  private running: Promise<void> | null = null;

  constructor(private db: Db) {}

  status(): ScanStatusT {
    return { ...this.state };
  }

  cancel() {
    this.cancelled = true;
  }

  async onIdle() {
    while (this.running) await this.running;
  }

  enqueue(folderIds: string[] | "all") {
    if (this.running) return; // coalesce: one scan at a time (spec 5.1)
    this.cancelled = false;
    this.state = { state: "queued", foldersWalked: 0, reposFound: 0, startedAt: now(), error: null };
    this.running = this.run(folderIds).finally(() => {
      this.running = null;
    });
  }

  private async run(folderIds: string[] | "all") {
    try {
      this.state.state = "discovering";
      const targets = this.db
        .select()
        .from(scanFolders)
        .where(
          folderIds === "all"
            ? eq(scanFolders.isEnabled, 1)
            : and(eq(scanFolders.isEnabled, 1), inArray(scanFolders.id, folderIds)),
        )
        .all();

      for (const folder of targets) {
        const { repos: found } = await discoverRepos(folder.path, { shouldCancel: () => this.cancelled });
        const foundPaths = new Set(found.map((r) => r.path));

        for (const r of found) {
          const existing = this.db.select().from(repos).where(eq(repos.path, r.path)).get();
          if (existing) {
            this.db.update(repos)
              .set({ lastModifiedAt: r.lastModifiedAt, stackMarkers: JSON.stringify(r.stackMarkers),
                     scanFolderId: folder.id, isMissing: 0, updatedAt: now() })
              .where(eq(repos.id, existing.id)).run();
          } else {
            this.db.insert(repos).values({
              id: uuidv7(), name: r.name, path: r.path, scanFolderId: folder.id,
              stackMarkers: JSON.stringify(r.stackMarkers), lastModifiedAt: r.lastModifiedAt,
              gitStatus: "unknown", createdAt: now(), updatedAt: now(),
            } as any).run();
          }
          this.state.reposFound++;
        }

        // vanished repos → missing, never silently dropped (design.md Section 1)
        const known = this.db.select().from(repos).where(eq(repos.scanFolderId, folder.id)).all();
        for (const k of known) {
          if (!foundPaths.has(k.path))
            this.db.update(repos).set({ isMissing: 1, updatedAt: now() }).where(eq(repos.id, k.id)).run();
        }

        this.db.update(scanFolders).set({ lastScannedAt: now() }).where(eq(scanFolders.id, folder.id)).run();
        this.state.foldersWalked++;
        if (this.cancelled) break;
      }
      this.state.state = this.cancelled ? "cancelled" : "done";
    } catch (e) {
      this.state.state = "failed";
      this.state.error = (e as Error).message;
    }
  }
}
```

- [ ] **Step 4: Implement routes**

`packages/server/src/routes/scans.ts`:
```ts
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { ApiError } from "../app.js";
import { scanFolders } from "../db/schema.js";

export async function scanRoutes(app: FastifyInstance) {
  app.post("/api/scan-folders/scan-all", async (_req, reply) => {
    app.scanQueue.enqueue("all");
    return reply.status(202).send(app.scanQueue.status());
  });
  app.post("/api/scan-folders/:id/scan", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!app.db.select().from(scanFolders).where(eq(scanFolders.id, id)).get())
      throw new ApiError(404, "NOT_FOUND", "Scan folder not found");
    app.scanQueue.enqueue([id]);
    return reply.status(202).send(app.scanQueue.status());
  });
  app.get("/api/scans/current", async () => app.scanQueue.status());
  app.post("/api/scans/cancel", async (_req, reply) => {
    app.scanQueue.cancel();
    return reply.status(202).send(app.scanQueue.status());
  });
}
```

`packages/server/src/routes/repos.ts`:
```ts
import type { FastifyInstance } from "fastify";
import { isNotNull } from "drizzle-orm";
import { repos } from "../db/schema.js";

export function repoToDto(r: typeof repos.$inferSelect) {
  return {
    id: r.id, name: r.name, path: r.path, scanFolderId: r.scanFolderId,
    remoteUrl: r.remoteUrl, currentBranch: r.currentBranch,
    gitStatus: r.gitStatus as "clean" | "dirty" | "unknown",
    lastModifiedAt: r.lastModifiedAt, lastOpenedAt: r.lastOpenedAt,
    openCount: r.openCount, sizeBytes: r.sizeBytes, depsSizeBytes: r.depsSizeBytes,
    note: r.note, stackMarkers: JSON.parse(r.stackMarkers) as string[],
    isPinned: r.isPinned === 1, isArchived: r.isArchived === 1, isMissing: r.isMissing === 1,
  };
}

export async function repoRoutes(app: FastifyInstance) {
  app.get("/api/repos", async () =>
    app.db.select().from(repos).where(isNotNull(repos.scanFolderId)).all().map(repoToDto),
  );
}
```

In `app.ts` extend the module declaration and registration:
```ts
import { ScanQueue } from "./services/scan-queue.js";
import { scanRoutes } from "./routes/scans.js";
import { repoRoutes } from "./routes/repos.js";
// module augmentation gains: scanQueue: ScanQueue;
// inside buildApp:
app.decorate("scanQueue", new ScanQueue(db));
app.register(scanRoutes);
app.register(repoRoutes);
```

- [ ] **Step 5: Run, verify pass** - `pnpm --filter @lunor/server test` → PASS (all files).

- [ ] **Step 6: Commit** - `git commit -am "feat(server): scan queue, scan routes, repo list"`

---

### Task 8: CLI entry

**Files:**
- Create: `packages/server/src/cli.ts`
- Test: `packages/server/test/cli.test.ts` (arg parsing only; boot is covered by the phase gate)

**Interfaces:**
- Produces: `parseArgs(argv: string[]): { port: number; dbPath: string; open: boolean }` (exported for tests); `main()` boots Fastify on `127.0.0.1`, serves `packages/web/dist` if present, opens browser unless `--no-open`.
- Consumes: `buildApp` (Task 4).

- [ ] **Step 1: Failing test**

`packages/server/test/cli.test.ts`:
```ts
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs } from "../src/cli.js";

describe("parseArgs", () => {
  it("defaults", () => {
    expect(parseArgs([])).toEqual({
      port: 3333, open: true,
      dbPath: join(homedir(), ".config", "lunor", "lunor.db"),
    });
  });
  it("overrides", () => {
    const r = parseArgs(["--port", "4000", "--db", "/tmp/x.db", "--no-open"]);
    expect(r).toEqual({ port: 4000, dbPath: "/tmp/x.db", open: false });
  });
});
```

- [ ] **Step 2: Run, verify fail** → FAIL.

- [ ] **Step 3: Implement**

`packages/server/src/cli.ts`:
```ts
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";

export function parseArgs(argv: string[]) {
  let port = 3333;
  let dbPath = process.env.APPDATA
    ? join(process.env.APPDATA, "lunor", "lunor.db")
    : join(homedir(), ".config", "lunor", "lunor.db");
  let open = true;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--port") port = Number(argv[++i]);
    else if (argv[i] === "--db") dbPath = argv[++i]!;
    else if (argv[i] === "--no-open") open = false;
  }
  return { port, dbPath, open };
}

async function main() {
  const { buildApp } = await import("./app.js");
  const opts = parseArgs(process.argv.slice(2));
  const app = buildApp({ dbPath: opts.dbPath });

  const webDist = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "web", "dist");
  if (existsSync(webDist)) {
    const fastifyStatic = (await import("@fastify/static")).default;
    app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/"))
        return reply.status(404).send({ error: { code: "NOT_FOUND", message: "Route not found" } });
      return reply.sendFile("index.html"); // SPA fallback
    });
  }

  await app.listen({ port: opts.port, host: "127.0.0.1" });
  const url = `http://localhost:${opts.port}`;
  console.log(`Lunor running at ${url}`);
  if (opts.open) (await import("open")).default(url).catch(() => {});
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) main();
```

Note: the Windows dbPath default uses `APPDATA` per spec Section 4. The static registration replaces the 404 handler from Task 4 only when a web build exists; API 404s keep the envelope.

- [ ] **Step 4: Run, verify pass** → PASS. Also boot check: `pnpm --filter @lunor/server dev -- --no-open --db /tmp/lunor-dev.db` prints `Lunor running at http://localhost:3333`; `curl -s localhost:3333/api/health` → `{"ok":true}`. Ctrl-C to stop.

- [ ] **Step 5: Commit** - `git commit -am "feat(server): lunor CLI entry with static SPA serving"`

---

### Task 9: Web scaffold

**Files:**
- Create: `packages/web/package.json`, `packages/web/vite.config.ts`, `packages/web/tsconfig.json`, `packages/web/index.html`, `packages/web/src/main.tsx`, `packages/web/src/index.css`, `packages/web/src/api/client.ts`

**Interfaces:**
- Produces: Vite app that builds to `packages/web/dist`; dev server proxies `/api` to `localhost:3333`; `api<T>(path, init?)` fetch helper; design tokens as CSS variables.

- [ ] **Step 1: Package files**

`packages/web/package.json`:
```json
{
  "name": "@lunor/web", "version": "0.0.0", "type": "module", "private": true,
  "scripts": { "dev": "vite", "build": "vite build", "typecheck": "tsc --noEmit", "test": "echo no-unit-tests" },
  "dependencies": {
    "@lunor/shared": "workspace:*",
    "react": "^19.0.0", "react-dom": "^19.0.0",
    "@tanstack/react-query": "^5.62.0"
  },
  "devDependencies": {
    "@types/react": "^19.0.0", "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^4.3.4", "tailwindcss": "^4.0.0",
    "@tailwindcss/vite": "^4.0.0", "typescript": "^5.6.0", "vite": "^6.0.0"
  }
}
```

`packages/web/vite.config.ts`:
```ts
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { "/api": "http://127.0.0.1:3333" } },
});
```

`packages/web/tsconfig.json`:
```json
{ "extends": "../../tsconfig.base.json", "compilerOptions": { "jsx": "react-jsx", "module": "ESNext", "moduleResolution": "bundler", "noEmit": true }, "include": ["src"] }
```

`packages/web/index.html`:
```html
<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Lunor</title>
  </head>
  <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>
</html>
```

- [ ] **Step 2: Tokens and entry**

`packages/web/src/index.css` (tokens from design.md Section 3; Geist loaded as self-hosted files in Phase 5 polish, system fallback until then):
```css
@import "tailwindcss";

:root {
  --bg: #0a0a0b; --surface-1: #111113; --surface-2: #18181b;
  --border: #26262b; --text-1: #ededef; --text-2: #8b8b93;
  --accent: #7c8cf8; --ok: #4ade80; --warn: #fbbf24; --danger: #f87171;
}
body {
  background: var(--bg); color: var(--text-1);
  font-family: "Geist", system-ui, sans-serif;
  font-size: 14px; line-height: 1.5;
}
```

`packages/web/src/api/client.ts`:
```ts
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "content-type": "application/json" },
    ...init,
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
  return body as T;
}
```

`packages/web/src/main.tsx`:
```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import "./index.css";

const qc = new QueryClient();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
```

(`App.tsx` arrives in Task 10; create a placeholder `export function App() { return <div>Lunor</div>; }` so the build passes.)

- [ ] **Step 3: Verify** - `pnpm install && pnpm --filter @lunor/web build` → dist/ produced. `pnpm --filter @lunor/web typecheck` → clean.

- [ ] **Step 4: Commit** - `git commit -am "feat(web): vite react scaffold with design tokens"`

---

### Task 10: Onboarding and dashboard list UI

**Files:**
- Create: `packages/web/src/App.tsx`, `packages/web/src/screens/Onboarding.tsx`, `packages/web/src/screens/Dashboard.tsx`, `packages/web/src/components/ScanStrip.tsx`
- Modify: `packages/web/src/App.tsx` placeholder from Task 9

**Interfaces:**
- Consumes: API routes from Tasks 5 and 7 via `api()` helper; types from `@lunor/shared`.
- Produces: working first-run flow - zero scan folders shows Onboarding; otherwise Dashboard with repo list and ambient scan strip.

- [ ] **Step 1: App shell with data-driven routing**

`packages/web/src/App.tsx`:
```tsx
import { useQuery } from "@tanstack/react-query";
import type { ScanFolderT } from "@lunor/shared";
import { api } from "./api/client.js";
import { Dashboard } from "./screens/Dashboard.js";
import { Onboarding } from "./screens/Onboarding.js";

export function App() {
  const folders = useQuery({
    queryKey: ["scan-folders"],
    queryFn: () => api<ScanFolderT[]>("/api/scan-folders"),
  });
  if (folders.isLoading) return null;
  if (folders.isError) return <p className="p-6" style={{ color: "var(--danger)" }}>Cannot reach the Lunor server.</p>;
  return folders.data!.length === 0 ? <Onboarding /> : <Dashboard />;
}
```

- [ ] **Step 2: Onboarding screen**

`packages/web/src/screens/Onboarding.tsx` (the one cinematic moment - design.md Section 3; validated text path input per design.md open question 1):
```tsx
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api/client.js";

export function Onboarding() {
  const qc = useQueryClient();
  const [path, setPath] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const add = useMutation({
    mutationFn: (p: string) => api("/api/scan-folders", { method: "POST", body: JSON.stringify({ path: p }) }),
    onSuccess: (_d, p) => { setAdded((a) => [...a, p]); setPath(""); setError(null); },
    onError: (e) => setError(e.message),
  });
  const start = useMutation({
    mutationFn: () => api("/api/scan-folders/scan-all", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scan-folders"] }),
  });

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-8 px-6">
      <h1 className="text-4xl font-semibold tracking-tight max-w-3xl text-center">
        Choose folders where Lunor should look for code repositories.
      </h1>
      <form
        className="flex gap-2 w-full max-w-xl"
        onSubmit={(e) => { e.preventDefault(); if (path) add.mutate(path); }}
      >
        <input
          value={path} onChange={(e) => setPath(e.target.value)}
          placeholder="/home/you/projects" autoFocus
          className="flex-1 rounded-md px-3 py-2 font-mono text-sm"
          style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
        />
        <button type="submit" className="rounded-md px-4 py-2 font-medium"
          style={{ background: "var(--accent)", color: "var(--bg)" }}>
          Add Folder
        </button>
      </form>
      {error && <p className="text-sm" style={{ color: "var(--warn)" }}>{error}</p>}
      {added.length > 0 && (
        <>
          <ul className="font-mono text-sm" style={{ color: "var(--text-2)" }}>
            {added.map((p) => <li key={p}>{p}</li>)}
          </ul>
          <button onClick={() => start.mutate()} className="rounded-md px-6 py-2.5 font-medium"
            style={{ background: "var(--accent)", color: "var(--bg)" }}>
            Start Scan
          </button>
        </>
      )}
    </main>
  );
}
```

- [ ] **Step 3: Scan strip + dashboard**

`packages/web/src/components/ScanStrip.tsx`:
```tsx
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ScanStatusT } from "@lunor/shared";
import { api } from "../api/client.js";

export function ScanStrip() {
  const qc = useQueryClient();
  const scan = useQuery({
    queryKey: ["scan-status"],
    queryFn: () => api<ScanStatusT>("/api/scans/current"),
    refetchInterval: (q) =>
      ["queued", "discovering", "sizing"].includes(q.state.data?.state ?? "") ? 1000 : false,
  });
  const s = scan.data;
  if (!s || !["queued", "discovering", "sizing"].includes(s.state)) return null;
  return (
    <div role="status" className="flex items-center gap-3 px-4 py-1.5 text-xs"
      style={{ background: "var(--surface-2)", borderBottom: "1px solid var(--border)", color: "var(--text-2)" }}>
      <span>Scanning… {s.reposFound} repos found</span>
      <button
        onClick={async () => { await api("/api/scans/cancel", { method: "POST" }); qc.invalidateQueries(); }}
        className="underline">
        Cancel
      </button>
    </div>
  );
}
```

`packages/web/src/screens/Dashboard.tsx` (Phase 1 = list only; cards, filters, search, side panel come in Phases 2-4):
```tsx
import { useQuery } from "@tanstack/react-query";
import type { RepoT } from "@lunor/shared";
import { api } from "../api/client.js";
import { ScanStrip } from "../components/ScanStrip.js";

function fmtSize(n: number | null) {
  if (n === null) return "…";
  if (n > 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n > 1e6) return `${(n / 1e6).toFixed(0)} MB`;
  return `${Math.ceil(n / 1e3)} KB`;
}

export function Dashboard() {
  const repos = useQuery({
    queryKey: ["repos"],
    queryFn: () => api<RepoT[]>("/api/repos"),
    refetchInterval: 2000,
  });
  const list = repos.data ?? [];
  return (
    <main className="min-h-screen">
      <header className="px-6 py-4 flex items-center justify-between"
        style={{ borderBottom: "1px solid var(--border)" }}>
        <h1 className="text-xl font-semibold">Lunor</h1>
        <button
          onClick={() => api("/api/scan-folders/scan-all", { method: "POST" })}
          className="rounded-md px-3 py-1.5 text-sm font-medium"
          style={{ background: "var(--accent)", color: "var(--bg)" }}>
          Scan All
        </button>
      </header>
      <ScanStrip />
      {list.length === 0 ? (
        <p className="p-10 text-center" style={{ color: "var(--text-2)" }}>
          No repositories found in your scan folders.
        </p>
      ) : (
        <ul className="px-6 py-4">
          {list.map((r) => (
            <li key={r.id} className="flex items-center gap-4 py-2 text-sm"
              style={{ borderBottom: "1px solid var(--border)", opacity: r.isMissing ? 0.5 : 1 }}>
              <span className="font-semibold w-56 truncate">{r.name}</span>
              <span className="font-mono text-xs" style={{ color: "var(--text-2)" }}>
                {r.stackMarkers.join(" · ")}
              </span>
              <span className="ml-auto font-mono text-xs" style={{ color: "var(--text-2)" }}>
                {fmtSize(r.sizeBytes)}
              </span>
              {r.isMissing && <span className="text-xs" style={{ color: "var(--warn)" }}>missing</span>}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
```

- [ ] **Step 4: Verify manually**

```bash
pnpm --filter @lunor/server dev -- --no-open --db /tmp/lunor-dev.db   # terminal 1
pnpm --filter @lunor/web dev                                          # terminal 2
```
Open the Vite URL: onboarding appears (fresh db), add a real folder, Start Scan, dashboard lists repos with marker badges. Delete a repo dir on disk, Scan All again → row dims with "missing".

- [ ] **Step 5: Typecheck + build + commit**

Run: `pnpm typecheck && pnpm --filter @lunor/web build`
```bash
git add -A && git commit -m "feat(web): onboarding and dashboard repo list"
```

---

### Task 11: Phase gate - production-mode smoke test

**Files:**
- Create: `packages/server/test/smoke.test.ts`

- [ ] **Step 1: Smoke test (real HTTP, built SPA)**

`packages/server/test/smoke.test.ts`:
```ts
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
    const base = `http://127.0.0.1:${(app.server.address() as any).port}`;

    const created = await fetch(`${base}/api/scan-folders`, {
      method: "POST", headers: { "content-type": "application/json" },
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
    expect(existsSync(resolve(__dirname, "../../web/dist/index.html"))).toBe(true);
  });
});
```

- [ ] **Step 2: Run the gate**

Run: `pnpm --filter @lunor/web build && pnpm --filter @lunor/server test && pnpm typecheck && pnpm lint`
Expected: all green.

- [ ] **Step 3: Manual production check**

Run: `pnpm --filter @lunor/server dev -- --db /tmp/lunor-prod-check.db`
Expected: browser opens `http://localhost:3333`, SPA served by Fastify (not Vite), onboarding flow works end to end.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "test: phase 1 gate - end-to-end smoke over real HTTP"
```

---

## Phase 1 exit criteria (map to PRD Section 26)

- Criteria 1, 2, 3, 4, 14 (partial - scan-all + per-folder), 15, 16 satisfied.
- Explicitly NOT in Phase 1: sizes (Phase 3), git fields (Phase 5), search/filters/pins/notes (Phase 4), open actions (Phase 2), cleanup (Phase 3), archive (Phase 4).

## Next plans (written at each phase boundary, not now)

- Phase 2: launcher + platform adapter + open actions + usage tracking.
- Phase 3: size pass, dependency detection, cleanup dashboard, guarded deletion.
- Phase 4: notes, pins, filters, sorting, FTS5 search, archive, cards + side panel UI.
- Phase 5: git inspector, confirmations polish, settings page, Windows pass, Geist self-hosting, a11y sweep.
