# Lunor Phase 3: Sizes and Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repos get real sizes and dependency-folder breakdowns during scans; a cleanup dashboard ranks candidates; the user permanently deletes dependency folders through a guarded, confirmed flow that never touches source files.

**Architecture:** `disk.ts` (size walker + dependency detection, pure fs), a sizing pass appended to `ScanQueue.run()` (state `sizing`, cancellable), `classification.ts` (PRD Section 20 thresholds, pure functions), cleanup routes, and a `/cleanup` page behind TanStack Router (introduced this phase; Dashboard moves to route `/`).

**Tech Stack:** adds `@tanstack/react-router@^1` to `@lunor/web`. No new server dependencies.

## Global Constraints

Phase 1/2 headers apply. Additions:

- Dependency deletion is PERMANENT (`fs.rm`, D3) and only ever targets `dependency_folders` rows resolved by ID whose type is in `DEP_TYPES` - never client-supplied paths.
- Deletion re-validates on the server immediately before `rm`: row exists, realpath inside owning repo, repo actionable (guard from Phase 2), final path segment equals the known folder name for its type.
- Confirm dialogs state byte totals and use the word "permanently".

## Existing interfaces consumed

- `assertRepoActionable(app, repoId)` (Phase 2 guard).
- `ScanQueue` internals: `state`, `cancelled`, `run()` (Phase 1); `ScanStatus` already includes `"sizing"`.
- `dependencyFolders` table (Phase 1 schema: id, repoId, path, type, sizeBytes, lastSeenAt).
- Web: `toast`, route components, `api<T>`.

---

### Task 1: Disk service - sizes and dependency detection

**Files:**
- Create: `packages/server/src/services/disk.ts`
- Test: `packages/server/test/disk.test.ts`

**Interfaces:**
- Produces: `DEP_TYPES: ReadonlyArray<string>` (exact list below); `detectDepFolders(repoPath: string): Promise<{ path: string; type: string }[]>` (top level + one level deep, e.g. `packages/*/node_modules`); `dirSize(path: string, shouldCancel?: () => boolean): Promise<number>` (sum of file sizes, skips symlinks, permission errors count as 0).

- [ ] **Step 1: Failing tests**

`packages/server/test/disk.test.ts`:
```ts
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { detectDepFolders, dirSize } from "../src/services/disk.js";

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
    expect(found.some((f) => f.type === "src")).toBe(false);
  });
});
```

- [ ] **Step 2: Run, verify fail.**

- [ ] **Step 3: Implement**

`packages/server/src/services/disk.ts`:
```ts
import { opendir, stat } from "node:fs/promises";
import { basename, join } from "node:path";

export const DEP_TYPES = [
  "node_modules", ".venv", "venv", "__pycache__", ".next", "dist", "build",
  "target", ".turbo", ".cache", "coverage", ".pytest_cache", ".mypy_cache",
  ".parcel-cache", ".nuxt", ".output", "vendor",
] as const;

const DEP_SET = new Set<string>(DEP_TYPES);

export async function dirSize(path: string, shouldCancel?: () => boolean): Promise<number> {
  let total = 0;
  const stack = [path];
  while (stack.length > 0) {
    if (shouldCancel?.()) break;
    const dir = stack.pop()!;
    let entries;
    try {
      entries = await opendir(dir);
    } catch {
      continue;
    }
    for await (const e of entries) {
      if (e.isSymbolicLink()) continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (e.isFile()) {
        try {
          total += (await stat(full)).size;
        } catch {}
      }
    }
  }
  return total;
}

async function listDirs(path: string): Promise<string[]> {
  try {
    const out: string[] = [];
    const entries = await opendir(path);
    for await (const e of entries)
      if (e.isDirectory() && !e.isSymbolicLink()) out.push(join(path, e.name));
    return out;
  } catch {
    return [];
  }
}

// Top level plus exactly one nested level (monorepo workspaces), skipping .git.
export async function detectDepFolders(repoPath: string) {
  const found: { path: string; type: string }[] = [];
  const level1 = await listDirs(repoPath);
  const scanTargets: Array<{ dir: string; depth: 1 | 2 }> = [];
  for (const d of level1) {
    const name = basename(d);
    if (name === ".git") continue;
    if (DEP_SET.has(name)) found.push({ path: d, type: name });
    else scanTargets.push({ dir: d, depth: 2 });
  }
  for (const t of scanTargets) {
    for (const d of await listDirs(t.dir)) {
      const name = basename(d);
      if (DEP_SET.has(name)) found.push({ path: d, type: name });
      else {
        // one more hop for packages/*/node_modules layouts
        for (const dd of await listDirs(d)) {
          const n2 = basename(dd);
          if (DEP_SET.has(n2)) found.push({ path: dd, type: n2 });
        }
      }
    }
  }
  return found;
}
```

- [ ] **Step 4: Run, verify pass.** **Step 5: Commit** - `git commit -am "feat(server): disk service (dir sizes, dependency folder detection)"`

---

### Task 2: Sizing pass in the scan queue

**Files:**
- Modify: `packages/server/src/services/scan-queue.ts`
- Test: extend `packages/server/test/scans.test.ts`

**Interfaces:**
- Produces: after discovery, `state.state = "sizing"`; for every non-missing repo of the scanned folders: `size_bytes`, `deps_size_bytes` updated; `dependency_folders` rows replaced (delete by repoId, insert fresh with sizes and `last_seen_at`). Cancellation checked between repos; already-written sizes survive cancel.

- [ ] **Step 1: Failing test** (append to `scans.test.ts`; fixture repo gains `node_modules` with a 5 KB file and a 1 KB source file)

```ts
it("sizing pass fills sizes and dependency folders", async () => {
  const app = buildApp({ dbPath: tmpDb() });
  const root = mkdtempSync(join(tmpdir(), "lunor-scan-"));
  mkdirSync(join(root, "app", ".git"), { recursive: true });
  writeFileSync(join(root, "app", "index.js"), "x".repeat(1000));
  mkdirSync(join(root, "app", "node_modules", "p"), { recursive: true });
  writeFileSync(join(root, "app", "node_modules", "p", "b.js"), "y".repeat(5000));
  await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: root } });
  await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
  await app.scanQueue.onIdle();
  const repo = (await app.inject({ method: "GET", url: "/api/repos" })).json()[0];
  expect(repo.sizeBytes).toBeGreaterThanOrEqual(6000);
  expect(repo.depsSizeBytes).toBeGreaterThanOrEqual(5000);
  expect(repo.depsSizeBytes).toBeLessThan(repo.sizeBytes);
});
```
(add `writeFileSync` to the fs imports in this test file)

- [ ] **Step 2: Run, verify fail** (sizes currently null).

- [ ] **Step 3: Implement** - in `scan-queue.ts` `run()`, after the per-folder discovery loop and before setting the final state:

```ts
// ---- sizing pass ----
this.state.state = "sizing";
const toSize = this.db.select().from(repos)
  .where(and(eq(repos.isMissing, 0), inArray(repos.scanFolderId, targets.map((t) => t.id))))
  .all();
for (const repo of toSize) {
  if (this.cancelled) break;
  const depFolders = await detectDepFolders(repo.path);
  let depsTotal = 0;
  this.db.delete(dependencyFolders).where(eq(dependencyFolders.repoId, repo.id)).run();
  for (const df of depFolders) {
    if (this.cancelled) break;
    const size = await dirSize(df.path, () => this.cancelled);
    depsTotal += size;
    this.db.insert(dependencyFolders).values({
      id: uuidv7(), repoId: repo.id, path: df.path, type: df.type,
      sizeBytes: size, lastSeenAt: now(),
    }).run();
  }
  const total = await dirSize(repo.path, () => this.cancelled);
  this.db.update(repos)
    .set({ sizeBytes: total, depsSizeBytes: depsTotal, updatedAt: now() })
    .where(eq(repos.id, repo.id)).run();
}
```
Imports to add: `dependencyFolders` from schema, `detectDepFolders`, `dirSize` from `./disk.js`.
Hoist `targets` so the sizing pass can reference it (it is already in scope in `run()`).

- [ ] **Step 4: Run, verify pass (all server tests).** **Step 5: Commit** - `git commit -am "feat(server): sizing pass (repo size, dependency folder sizes)"`

---

### Task 3: Classification

**Files:**
- Create: `packages/server/src/services/classification.ts`
- Test: `packages/server/test/classification.test.ts`

**Interfaces:**
- Produces: `activityOf(r: { lastOpenedAt: string | null; lastModifiedAt: string | null }, nowMs?: number): "active" | "warm" | "stale"`; `isCleanupCandidate(r: { depsSizeBytes: number | null; lastOpenedAt: string | null; lastModifiedAt: string | null }, nowMs?: number): boolean` (PRD Section 20: deps > 300 MB AND not active); `staleDays(r, nowMs?): number`.

- [ ] **Step 1: Failing test**

`packages/server/test/classification.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { activityOf, isCleanupCandidate } from "../src/services/classification.js";

const day = 86_400_000;
const NOW = Date.parse("2026-07-06T00:00:00Z");
const iso = (daysAgo: number) => new Date(NOW - daysAgo * day).toISOString();

describe("classification", () => {
  it("active within 14 days, warm within 90, stale beyond", () => {
    expect(activityOf({ lastOpenedAt: iso(3), lastModifiedAt: null }, NOW)).toBe("active");
    expect(activityOf({ lastOpenedAt: null, lastModifiedAt: iso(50) }, NOW)).toBe("warm");
    expect(activityOf({ lastOpenedAt: iso(200), lastModifiedAt: iso(150) }, NOW)).toBe("stale");
    expect(activityOf({ lastOpenedAt: null, lastModifiedAt: null }, NOW)).toBe("stale");
  });
  it("cleanup candidate: >300MB deps and not active", () => {
    const big = 400 * 1024 * 1024;
    expect(isCleanupCandidate({ depsSizeBytes: big, lastOpenedAt: iso(100), lastModifiedAt: null }, NOW)).toBe(true);
    expect(isCleanupCandidate({ depsSizeBytes: big, lastOpenedAt: iso(2), lastModifiedAt: null }, NOW)).toBe(false);
    expect(isCleanupCandidate({ depsSizeBytes: 1000, lastOpenedAt: iso(100), lastModifiedAt: null }, NOW)).toBe(false);
    expect(isCleanupCandidate({ depsSizeBytes: null, lastOpenedAt: iso(100), lastModifiedAt: null }, NOW)).toBe(false);
  });
});
```

- [ ] **Step 2: Run, verify fail.**

- [ ] **Step 3: Implement**

`packages/server/src/services/classification.ts`:
```ts
const DAY = 86_400_000;
const CLEANUP_DEPS_THRESHOLD = 300 * 1024 * 1024;

type Dates = { lastOpenedAt: string | null; lastModifiedAt: string | null };

function newestMs(r: Dates): number | null {
  const times = [r.lastOpenedAt, r.lastModifiedAt]
    .filter((t): t is string => t !== null)
    .map((t) => Date.parse(t));
  return times.length > 0 ? Math.max(...times) : null;
}

export function activityOf(r: Dates, nowMs = Date.now()): "active" | "warm" | "stale" {
  const newest = newestMs(r);
  if (newest === null) return "stale";
  const age = nowMs - newest;
  if (age <= 14 * DAY) return "active";
  if (age <= 90 * DAY) return "warm";
  return "stale";
}

export function staleDays(r: Dates, nowMs = Date.now()): number {
  const newest = newestMs(r);
  return newest === null ? Number.MAX_SAFE_INTEGER : Math.floor((nowMs - newest) / DAY);
}

export function isCleanupCandidate(
  r: Dates & { depsSizeBytes: number | null },
  nowMs = Date.now(),
): boolean {
  if (r.depsSizeBytes === null || r.depsSizeBytes <= CLEANUP_DEPS_THRESHOLD) return false;
  return activityOf(r, nowMs) !== "active";
}
```

- [ ] **Step 4: Run, verify pass.** **Step 5: Commit** - `git commit -am "feat(server): activity classification and cleanup candidacy"`

---

### Task 4: Cleanup and delete-deps routes

**Files:**
- Create: `packages/server/src/routes/cleanup.ts`
- Modify: `packages/server/src/app.ts` (register), `packages/shared/src/index.ts` (append)
- Test: `packages/server/test/cleanup.test.ts`

**Interfaces:**
- Produces (shared): `CleanupSummary = { totalSizeBytes, totalDepsBytes, candidateCount: number }`; `CleanupCandidate = { repo: Repo, staleDays: number, depFolders: { id, path, type, sizeBytes }[] }`; `DeleteDepsBody = { folderIds: string[] }`; `DeleteDepsResult = { freedBytes: number, failed: { id, reason: string }[] }`.
- Produces (server): `GET /api/cleanup/summary`; `GET /api/cleanup/candidates` (sorted by `staleDays * depsSizeBytes` descending); `POST /api/repos/:id/delete-deps` body `DeleteDepsBody` → `DeleteDepsResult`; `GET /api/repos/:id/dep-folders` → dep folder rows for the confirm dialog.
- Consumes: guard, classification, `DEP_TYPES`, `dirSize` recompute after delete.

- [ ] **Step 1: Failing tests**

`packages/server/test/cleanup.test.ts`:
```ts
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

async function seeded() {
  const app = buildApp({ dbPath: tmpDb() });
  const root = mkdtempSync(join(tmpdir(), "lunor-c-"));
  mkdirSync(join(root, "app", ".git"), { recursive: true });
  writeFileSync(join(root, "app", "keep.ts"), "source");
  mkdirSync(join(root, "app", "node_modules", "p"), { recursive: true });
  writeFileSync(join(root, "app", "node_modules", "p", "b.js"), "y".repeat(5000));
  await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: root } });
  await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
  await app.scanQueue.onIdle();
  const repo = (await app.inject({ method: "GET", url: "/api/repos" })).json()[0];
  return { app, root, repo };
}

describe("cleanup", () => {
  it("summary reports totals", async () => {
    const { app } = await seeded();
    const s = (await app.inject({ method: "GET", url: "/api/cleanup/summary" })).json();
    expect(s.totalDepsBytes).toBeGreaterThanOrEqual(5000);
    expect(s.totalSizeBytes).toBeGreaterThan(s.totalDepsBytes);
  });
  it("delete-deps removes folder from disk, keeps source, updates sizes, records event", async () => {
    const { app, root, repo } = await seeded();
    const folders = (await app.inject({ method: "GET", url: `/api/repos/${repo.id}/dep-folders` })).json();
    const res = await app.inject({
      method: "POST", url: `/api/repos/${repo.id}/delete-deps`,
      payload: { folderIds: folders.map((f: any) => f.id) },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().freedBytes).toBeGreaterThanOrEqual(5000);
    expect(existsSync(join(root, "app", "node_modules"))).toBe(false);
    expect(existsSync(join(root, "app", "keep.ts"))).toBe(true);
    const after = (await app.inject({ method: "GET", url: "/api/repos" })).json()[0];
    expect(after.depsSizeBytes).toBe(0);
  });
  it("rejects folder ids that do not belong to the repo", async () => {
    const { app, repo } = await seeded();
    const res = await app.inject({
      method: "POST", url: `/api/repos/${repo.id}/delete-deps`,
      payload: { folderIds: ["0192aaaa-aaaa-7aaa-aaaa-aaaaaaaaaaaa"] },
    });
    expect(res.json().failed).toHaveLength(1);
    expect(res.json().freedBytes).toBe(0);
  });
});
```

- [ ] **Step 2: Run, verify fail.**

- [ ] **Step 3: Implement**

Append to `packages/shared/src/index.ts`:
```ts
export const DeleteDepsBody = z.object({ folderIds: z.array(z.string()).min(1) });
export const DeleteDepsResult = z.object({
  freedBytes: z.number(),
  failed: z.array(z.object({ id: z.string(), reason: z.string() })),
});
export type DeleteDepsResultT = z.infer<typeof DeleteDepsResult>;
```

`packages/server/src/routes/cleanup.ts`:
```ts
import type { FastifyInstance } from "fastify";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { realpathSync, rmSync } from "node:fs";
import { basename, sep } from "node:path";
import { uuidv7 } from "uuidv7";
import { DeleteDepsBody } from "@lunor/shared";
import { dependencyFolders, repoEvents, repos } from "../db/schema.js";
import { isCleanupCandidate, staleDays } from "../services/classification.js";
import { DEP_TYPES } from "../services/disk.js";
import { assertRepoActionable } from "../services/guard.js";
import { repoToDto } from "./repos.js";

const now = () => new Date().toISOString();
const DEP_SET = new Set<string>(DEP_TYPES);

export async function cleanupRoutes(app: FastifyInstance) {
  app.get("/api/cleanup/summary", async () => {
    const all = app.db.select().from(repos).where(isNotNull(repos.scanFolderId)).all();
    return {
      totalSizeBytes: all.reduce((s, r) => s + (r.sizeBytes ?? 0), 0),
      totalDepsBytes: all.reduce((s, r) => s + (r.depsSizeBytes ?? 0), 0),
      candidateCount: all.filter((r) => isCleanupCandidate(r)).length,
    };
  });

  app.get("/api/cleanup/candidates", async () => {
    const all = app.db.select().from(repos).where(isNotNull(repos.scanFolderId)).all();
    return all
      .filter((r) => r.isMissing === 0 && isCleanupCandidate(r))
      .map((r) => ({
        repo: repoToDto(r),
        staleDays: staleDays(r),
        depFolders: app.db.select().from(dependencyFolders).where(eq(dependencyFolders.repoId, r.id)).all(),
      }))
      .sort((a, b) => b.staleDays * (b.repo.depsSizeBytes ?? 0) - a.staleDays * (a.repo.depsSizeBytes ?? 0));
  });

  app.get("/api/repos/:id/dep-folders", async (req) => {
    const { id } = req.params as { id: string };
    assertRepoActionable(app, id);
    return app.db.select().from(dependencyFolders).where(eq(dependencyFolders.repoId, id)).all();
  });

  app.post("/api/repos/:id/delete-deps", async (req) => {
    const { id } = req.params as { id: string };
    const body = DeleteDepsBody.parse(req.body);
    const { realPath } = assertRepoActionable(app, id);

    const rows = app.db.select().from(dependencyFolders)
      .where(and(eq(dependencyFolders.repoId, id), inArray(dependencyFolders.id, body.folderIds)))
      .all();
    const foundIds = new Set(rows.map((r) => r.id));
    const failed = body.folderIds
      .filter((fid) => !foundIds.has(fid))
      .map((fid) => ({ id: fid, reason: "Not a dependency folder of this repository" }));

    let freedBytes = 0;
    for (const row of rows) {
      // Re-validate each folder immediately before deletion.
      let real: string;
      try {
        real = realpathSync(row.path);
      } catch {
        failed.push({ id: row.id, reason: "Folder no longer exists" });
        app.db.delete(dependencyFolders).where(eq(dependencyFolders.id, row.id)).run();
        continue;
      }
      const inside = real.startsWith(realPath + sep);
      const safeName = DEP_SET.has(row.type) && basename(real) === row.type;
      if (!inside || !safeName) {
        failed.push({ id: row.id, reason: "Failed safety validation" });
        continue;
      }
      rmSync(real, { recursive: true, force: true });
      freedBytes += row.sizeBytes ?? 0;
      app.db.delete(dependencyFolders).where(eq(dependencyFolders.id, row.id)).run();
    }

    const remaining = app.db.select().from(dependencyFolders).where(eq(dependencyFolders.repoId, id)).all();
    const repo = app.db.select().from(repos).where(eq(repos.id, id)).get()!;
    app.db.update(repos).set({
      depsSizeBytes: remaining.reduce((s, r) => s + (r.sizeBytes ?? 0), 0),
      sizeBytes: Math.max(0, (repo.sizeBytes ?? 0) - freedBytes),
      updatedAt: now(),
    }).where(eq(repos.id, id)).run();
    app.db.insert(repoEvents).values({
      id: uuidv7(), repoId: id, eventType: "deps_deleted",
      metadataJson: JSON.stringify({ freedBytes, failed: failed.length }), createdAt: now(),
    }).run();

    return { freedBytes, failed };
  });
}
```

Register in `app.ts`: `app.register(cleanupRoutes);`

- [ ] **Step 4: Run, verify pass (all server tests).** **Step 5: Commit** - `git commit -am "feat(server): cleanup summary, candidates, guarded permanent delete-deps"`

---

### Task 5: Router and cleanup page

**Files:**
- Modify: `packages/web/package.json` (add `"@tanstack/react-router": "^1.90.0"`), `packages/web/src/main.tsx`, `packages/web/src/App.tsx`
- Create: `packages/web/src/screens/Cleanup.tsx`, `packages/web/src/components/DeleteDepsDialog.tsx`

**Interfaces:**
- Produces: routes `/` (existing App logic: onboarding gate + Dashboard) and `/cleanup`; header nav links between them; `<DeleteDepsDialog repoId folders onDone onClose>` reusable confirm dialog (also used from Dashboard rows and, later, the Phase 4 side panel).
- Consumes: cleanup routes (Task 4), `toast`.

- [ ] **Step 1: Router setup** (code-based routes; file-based routing is unnecessary at three routes)

`packages/web/src/main.tsx` becomes:
```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { Cleanup } from "./screens/Cleanup.js";
import { Toaster } from "./components/Toaster.js";
import "./index.css";

const rootRoute = createRootRoute();
const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", component: App });
const cleanupRoute = createRoute({ getParentRoute: () => rootRoute, path: "/cleanup", component: Cleanup });
const router = createRouter({ routeTree: rootRoute.addChildren([indexRoute, cleanupRoute]) });
declare module "@tanstack/react-router" {
  interface Register { router: typeof router }
}

const qc = new QueryClient();
const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element not found");
createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>
  </StrictMode>,
);
```
Dashboard header gains `<Link to="/cleanup">Cleanup</Link>`; Cleanup header links back. (`Link` from `@tanstack/react-router`.)

- [ ] **Step 2: DeleteDepsDialog**

`packages/web/src/components/DeleteDepsDialog.tsx`:
```tsx
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { DeleteDepsResultT } from "@lunor/shared";
import { api } from "../api/client.js";
import { toast } from "./Toaster.js";

type DepFolder = { id: string; path: string; type: string; sizeBytes: number | null };

function fmt(n: number) {
  return n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(0)} MB` : `${Math.ceil(n / 1e3)} KB`;
}

export function DeleteDepsDialog(props: {
  repoId: string; repoName: string; folders: DepFolder[];
  onDone: () => void; onClose: () => void;
}) {
  const [checked, setChecked] = useState<Set<string>>(new Set(props.folders.map((f) => f.id)));
  const total = props.folders.filter((f) => checked.has(f.id)).reduce((s, f) => s + (f.sizeBytes ?? 0), 0);
  const del = useMutation({
    mutationFn: () =>
      api<DeleteDepsResultT>(`/api/repos/${props.repoId}/delete-deps`, {
        method: "POST", body: JSON.stringify({ folderIds: [...checked] }),
      }),
    onSuccess: (r) => {
      toast(`Freed ${fmt(r.freedBytes)} from ${props.repoName}`, "ok");
      if (r.failed.length > 0) toast(`${r.failed.length} folder(s) failed: ${r.failed[0]?.reason}`);
      props.onDone();
    },
    onError: (e) => toast(e.message),
  });
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.6)" }}>
      <div className="w-full max-w-lg rounded-xl p-4 flex flex-col gap-3"
        style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
        <h2 className="font-semibold">Delete dependencies in {props.repoName}</h2>
        <ul className="max-h-64 overflow-y-auto text-sm">
          {props.folders.map((f) => (
            <li key={f.id} className="flex items-center gap-2 py-1.5" style={{ borderBottom: "1px solid var(--border)" }}>
              <input type="checkbox" checked={checked.has(f.id)}
                onChange={(e) => {
                  const next = new Set(checked);
                  e.target.checked ? next.add(f.id) : next.delete(f.id);
                  setChecked(next);
                }} />
              <span className="font-mono text-xs flex-1 truncate" title={f.path}>{f.path}</span>
              <span className="font-mono text-xs" style={{ color: "var(--text-2)" }}>{fmt(f.sizeBytes ?? 0)}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm">
          Source files are never touched. This deletes only the checked folders. This cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={props.onClose} autoFocus className="rounded-md px-3 py-1.5 text-sm"
            style={{ border: "1px solid var(--border)" }}>Cancel</button>
          <button disabled={checked.size === 0 || del.isPending} onClick={() => del.mutate()}
            className="rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-40"
            style={{ background: "var(--danger)", color: "var(--bg)" }}>
            {del.isPending ? "Deleting…" : `Permanently delete ${fmt(total)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Cleanup screen**

`packages/web/src/screens/Cleanup.tsx`:
```tsx
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../api/client.js";
import { DeleteDepsDialog } from "../components/DeleteDepsDialog.js";

type Summary = { totalSizeBytes: number; totalDepsBytes: number; candidateCount: number };
type Candidate = {
  repo: { id: string; name: string; depsSizeBytes: number | null };
  staleDays: number;
  depFolders: { id: string; path: string; type: string; sizeBytes: number | null }[];
};

const fmt = (n: number) =>
  n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(0)} MB` : `${Math.ceil(n / 1e3)} KB`;

export function Cleanup() {
  const qc = useQueryClient();
  const [target, setTarget] = useState<Candidate | null>(null);
  const summary = useQuery({ queryKey: ["cleanup-summary"], queryFn: () => api<Summary>("/api/cleanup/summary") });
  const candidates = useQuery({ queryKey: ["cleanup-candidates"], queryFn: () => api<Candidate[]>("/api/cleanup/candidates") });

  return (
    <main className="min-h-screen">
      <header className="px-6 py-4 flex items-center gap-6" style={{ borderBottom: "1px solid var(--border)" }}>
        <Link to="/" className="text-xl font-semibold">Lunor</Link>
        <span className="text-sm" style={{ color: "var(--text-2)" }}>Cleanup</span>
      </header>
      <section className="px-6 py-6 flex gap-8 font-mono text-sm">
        <div>Total size: {fmt(summary.data?.totalSizeBytes ?? 0)}</div>
        <div>Dependencies: {fmt(summary.data?.totalDepsBytes ?? 0)}</div>
        <div>Candidates: {summary.data?.candidateCount ?? 0}</div>
      </section>
      <section className="px-6">
        {(candidates.data ?? []).length === 0 ? (
          <p style={{ color: "var(--text-2)" }}>No cleanup candidates. Repos become candidates when dependencies exceed 300 MB and the repo has not been used in the last 14 days.</p>
        ) : (
          <ul>
            {(candidates.data ?? []).map((c) => (
              <li key={c.repo.id} className="flex items-center gap-4 py-2 text-sm" style={{ borderBottom: "1px solid var(--border)" }}>
                <span className="font-semibold w-56 truncate">{c.repo.name}</span>
                <span className="text-xs" style={{ color: "var(--text-2)" }}>
                  not used in {c.staleDays} days · {fmt(c.repo.depsSizeBytes ?? 0)} of dependencies
                </span>
                <button onClick={() => setTarget(c)} className="ml-auto rounded px-3 py-1 text-xs"
                  style={{ border: "1px solid var(--border)" }}>
                  Delete Dependencies
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {target && (
        <DeleteDepsDialog repoId={target.repo.id} repoName={target.repo.name} folders={target.depFolders}
          onClose={() => setTarget(null)}
          onDone={() => { setTarget(null); qc.invalidateQueries({ queryKey: ["cleanup-summary"] }); qc.invalidateQueries({ queryKey: ["cleanup-candidates"] }); qc.invalidateQueries({ queryKey: ["repos"] }); }} />
      )}
    </main>
  );
}
```

Also wire Dashboard: replace the UX-8 interim "—" with a shimmer while `scanActive` and state is `sizing`; each row gains a `Clean` action button (fetches `/api/repos/:id/dep-folders`, opens `DeleteDepsDialog`) when `depsSizeBytes` > 0.

- [ ] **Step 4: Verify manually** - scan a real folder, sizes fill in during "sizing"; cleanup page shows candidates (temporarily lower the 300 MB threshold locally to see data, revert before commit); delete deps on a scratch repo: folder gone, source intact, freed toast, summary updates.

- [ ] **Step 5: Gate + commit** - `pnpm --filter @lunor/web build && pnpm --filter @lunor/server test && pnpm typecheck && pnpm lint` → green. `git commit -am "feat(web): cleanup dashboard and guarded delete-deps flow"`. Update `docs/lunor-ux-debt.md`: UX-8 final shipped.

## Phase 3 exit criteria

PRD Section 26 criteria 7, 10, 13 satisfied; FR7 fully; Use Cases 5 and 8 demonstrable end to end.
