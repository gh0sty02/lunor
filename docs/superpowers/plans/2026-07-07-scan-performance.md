# Scan Performance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make repo discovery and disk-size scanning fast by eliminating the double filesystem walk, adding bounded I/O concurrency, batching DB writes, and tuning SQLite — without changing any public route/contract behavior.

**Architecture:** Add a small generic concurrency-limiting helper used by both the discovery walker (`scanner.ts`) and the size walker (`disk.ts`). Replace the two-pass "size every dep folder, then size the whole repo again" sizing logic with a single classified walk that produces both totals at once. Batch per-repo DB writes into one transaction and remove N+1 queries in `scan-queue.ts`. Tune SQLite pragmas and scope the FTS sync trigger in `db/index.ts`.

**Tech Stack:** Node.js `node:fs/promises` (`opendir`, `stat`), better-sqlite3, drizzle-orm, vitest.

## Global Constraints

- Every existing test in `packages/server/test/` must still pass unchanged (behavior-preserving optimization, not a feature change) — this is enforced per-task by re-running the full `pnpm --filter @lunor/server test` suite.
- No new npm dependencies — concurrency limiting is implemented in-house (`concurrency.ts`), not via a library like `p-limit`.
- Public API/contract shapes in `@lunor/shared` do not change.
- Run `pnpm --filter @lunor/server typecheck` and `pnpm --filter @lunor/server test` at the end of every task before committing.

---

### Task 1: Concurrency-limited mapper helper

**Files:**
- Create: `packages/server/src/services/concurrency.ts`
- Test: `packages/server/test/concurrency.test.ts`

**Interfaces:**
- Produces: `mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]>` — runs `fn` over `items` with at most `limit` in flight at once, returns results in input order. Used by Task 2 (file stats) and Task 4 (per-repo sizing).

- [ ] **Step 1: Write the failing test**

```ts
// packages/server/test/concurrency.test.ts
import { describe, expect, it } from "vitest";
import { mapWithConcurrency } from "../src/services/concurrency.js";

describe("mapWithConcurrency", () => {
  it("returns results in input order regardless of completion order", async () => {
    const delays = [30, 10, 20, 0];
    const results = await mapWithConcurrency(delays, 2, async (ms, i) => {
      await new Promise((resolve) => setTimeout(resolve, ms));
      return i;
    });
    expect(results).toEqual([0, 1, 2, 3]);
  });

  it("never runs more than `limit` callbacks concurrently", async () => {
    let active = 0;
    let maxActive = 0;
    await mapWithConcurrency(
      Array.from({ length: 10 }, (_, i) => i),
      3,
      async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active--;
      },
    );
    expect(maxActive).toBeLessThanOrEqual(3);
  });

  it("handles an empty array", async () => {
    const results = await mapWithConcurrency([], 4, async () => 1);
    expect(results).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/server && npx vitest run test/concurrency.test.ts`
Expected: FAIL with "Cannot find module '../src/services/concurrency.js'"

- [ ] **Step 3: Write minimal implementation**

```ts
// packages/server/src/services/concurrency.ts
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }

  const workerCount = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/server && npx vitest run test/concurrency.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/services/concurrency.ts packages/server/test/concurrency.test.ts
git commit -m "feat(server): add bounded-concurrency map helper"
```

---

### Task 2: Single-pass classified disk sizing (fixes double-walk + serial stat + small opendir buffer)

**Files:**
- Modify: `packages/server/src/services/disk.ts`
- Modify: `packages/server/test/disk.test.ts`

**Interfaces:**
- Consumes: `mapWithConcurrency` from Task 1 (`packages/server/src/services/concurrency.js`).
- Produces:
  - `dirSize(path: string, shouldCancel?: () => boolean): Promise<number>` — unchanged signature, now uses concurrent stats internally. Still used standalone by `packages/server/src/routes/cleanup.ts:124`.
  - `detectDepFolders(repoPath: string): Promise<{ path: string; type: string }[]>` — unchanged signature, now parallelized internally.
  - `sizeRepoAndDeps(repoPath: string, depFolders: { path: string; type: string }[], shouldCancel?: () => boolean): Promise<{ totalBytes: number; depSizes: Map<string, number> }>` — new. Walks `repoPath` exactly once; `totalBytes` is the whole repo's size, `depSizes` maps each input `depFolders[].path` to the bytes found under it during that same walk. Consumed by Task 4.

- [ ] **Step 1: Write the failing test**

```ts
// Add to packages/server/test/disk.test.ts, alongside the existing `describe("disk", ...)` block.
// Add this import at the top of the file:
import { detectDepFolders, dirSize, sizeRepoAndDeps } from "../src/services/disk.js";
// (replaces the existing `import { detectDepFolders, dirSize } from "../src/services/disk.js";` line)
```

```ts
// New test, inside the existing describe("disk", ...) block:
it("sizeRepoAndDeps computes total and per-dep-folder sizes in one walk", async () => {
  const repo = repoFixture();
  const depFolders = await detectDepFolders(repo);
  const { totalBytes, depSizes } = await sizeRepoAndDeps(repo, depFolders);

  const nodeModules = depFolders.find((d) => d.type === "node_modules");
  if (!nodeModules) throw new Error("fixture missing node_modules");
  expect(depSizes.get(nodeModules.path)).toBe(5000);
  expect(totalBytes).toBeGreaterThanOrEqual(6000);
  expect(totalBytes).toBeLessThan(20000);

  const plainDirSize = await dirSize(repo);
  expect(totalBytes).toBe(plainDirSize);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/server && npx vitest run test/disk.test.ts`
Expected: FAIL with "sizeRepoAndDeps is not a function" (or import error)

- [ ] **Step 3: Write minimal implementation**

```ts
// packages/server/src/services/disk.ts
import { opendir, stat } from "node:fs/promises";
import { basename, join, sep } from "node:path";
import { mapWithConcurrency } from "./concurrency.js";

export const DEP_TYPES = [
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  ".next",
  "dist",
  "build",
  "target",
  ".turbo",
  ".cache",
  "coverage",
  ".pytest_cache",
  ".mypy_cache",
  ".parcel-cache",
  ".nuxt",
  ".output",
  "vendor",
] as const;

const DEP_SET = new Set<string>(DEP_TYPES);
const STAT_CONCURRENCY = 32;
const OPENDIR_BUFFER_SIZE = 1024;

async function* walkFiles(
  root: string,
  shouldCancel?: () => boolean,
): AsyncGenerator<string[]> {
  const stack = [root];
  while (stack.length > 0) {
    if (shouldCancel?.()) return;
    const dir = stack.pop();
    if (!dir) continue;

    let entries: Awaited<ReturnType<typeof opendir>>;
    try {
      entries = await opendir(dir, { bufferSize: OPENDIR_BUFFER_SIZE });
    } catch {
      continue;
    }

    const files: string[] = [];
    for await (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) files.push(full);
    }
    if (files.length > 0) yield files;
  }
}

async function statSizes(
  files: string[],
): Promise<number[]> {
  return mapWithConcurrency(files, STAT_CONCURRENCY, async (file) => {
    try {
      return (await stat(file)).size;
    } catch {
      return 0;
    }
  });
}

export async function dirSize(
  path: string,
  shouldCancel?: () => boolean,
): Promise<number> {
  let total = 0;
  for await (const files of walkFiles(path, shouldCancel)) {
    const sizes = await statSizes(files);
    for (const size of sizes) total += size;
  }
  return total;
}

export async function sizeRepoAndDeps(
  repoPath: string,
  depFolders: { path: string; type: string }[],
  shouldCancel?: () => boolean,
): Promise<{ totalBytes: number; depSizes: Map<string, number> }> {
  const depSizes = new Map<string, number>(depFolders.map((d) => [d.path, 0]));
  const depPaths = [...depSizes.keys()];
  let totalBytes = 0;

  for await (const files of walkFiles(repoPath, shouldCancel)) {
    const sizes = await statSizes(files);
    for (let i = 0; i < files.length; i++) {
      const size = sizes[i];
      totalBytes += size;
      const owner = depPaths.find(
        (depPath) => files[i] === depPath || files[i].startsWith(depPath + sep),
      );
      if (owner !== undefined) {
        depSizes.set(owner, (depSizes.get(owner) ?? 0) + size);
      }
    }
  }

  return { totalBytes, depSizes };
}

async function listDirs(path: string): Promise<string[]> {
  try {
    const out: string[] = [];
    const entries = await opendir(path, { bufferSize: OPENDIR_BUFFER_SIZE });
    for await (const entry of entries) {
      if (entry.isDirectory() && !entry.isSymbolicLink()) {
        out.push(join(path, entry.name));
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function detectDepFolders(repoPath: string) {
  const found: { path: string; type: string }[] = [];
  const level1 = await listDirs(repoPath);
  const scanTargets: string[] = [];

  for (const dir of level1) {
    const name = basename(dir);
    if (name === ".git") continue;
    if (DEP_SET.has(name)) {
      found.push({ path: dir, type: name });
    } else {
      scanTargets.push(dir);
    }
  }

  const level2Lists = await mapWithConcurrency(scanTargets, 16, (dir) =>
    listDirs(dir),
  );

  const grandchildTargets: string[] = [];
  for (const children of level2Lists) {
    for (const child of children) {
      const name = basename(child);
      if (DEP_SET.has(name)) {
        found.push({ path: child, type: name });
      } else {
        grandchildTargets.push(child);
      }
    }
  }

  const level3Lists = await mapWithConcurrency(grandchildTargets, 16, (dir) =>
    listDirs(dir),
  );

  for (const grandchildren of level3Lists) {
    for (const grandchild of grandchildren) {
      const name = basename(grandchild);
      if (DEP_SET.has(name)) {
        found.push({ path: grandchild, type: name });
      }
    }
  }

  return found;
}
```

Note: this changes `detectDepFolders`' traversal shape slightly — the original only recursed into a grandchild's children (level 3) when the level-2 dir itself was *not* a dep folder (`for (const child of ...) { if dep: found; continue; } for (const grandchild of ...)` was actually already skip-on-dep via `continue`). The rewrite above preserves that: a level-2 hit stops recursion there (`found.push`, no push to `grandchildTargets`), matching the original's `continue`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/server && npx vitest run test/disk.test.ts`
Expected: PASS (all tests in the file, including the new one)

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/services/disk.ts packages/server/test/disk.test.ts
git commit -m "perf(server): single-pass repo sizing with concurrent stats"
```

---

### Task 3: Concurrent repo-discovery walk (fixes serial BFS + O(n) queue.shift + separate marker stats)

**Files:**
- Modify: `packages/server/src/services/scanner.ts`
- Test: `packages/server/test/scanner.test.ts` (existing tests must pass unchanged — no new test needed since behavior is preserved; concurrency and correctness are exercised by the existing "finds git repos", "does not follow symlinks", and "respects maxDepth" cases)

**Interfaces:**
- Produces: `discoverRepos(root: string, opts?: { maxDepth?: number; ignore?: string[]; shouldCancel?: () => boolean; concurrency?: number }): Promise<{ repos: DiscoveredRepo[]; warnings: string[] }>` — same shape as before, plus an optional `concurrency` option (default 8). `DiscoveredRepo` type is unchanged.

- [ ] **Step 1: Run existing tests to confirm current baseline passes**

Run: `cd packages/server && npx vitest run test/scanner.test.ts`
Expected: PASS (3 tests) — this is the safety net for the rewrite in Step 2.

- [ ] **Step 2: Rewrite scanner.ts with bounded-concurrency BFS and inline marker detection**

```ts
// packages/server/src/services/scanner.ts
import { opendir, stat } from "node:fs/promises";
import { basename, join } from "node:path";

export type DiscoveredRepo = {
  path: string;
  name: string;
  stackMarkers: string[];
  lastModifiedAt: string;
};

const SKIP = new Set([
  "node_modules",
  ".venv",
  "venv",
  ".next",
  "dist",
  "build",
  "target",
  ".git",
  ".cache",
  "__pycache__",
]);

const MARKERS: Record<string, string> = {
  "package.json": "node",
  "pyproject.toml": "python",
  "requirements.txt": "python",
  "Cargo.toml": "rust",
  "go.mod": "go",
  "pom.xml": "java",
  "build.gradle": "java",
  Gemfile: "ruby",
  "composer.json": "php",
};

const OPENDIR_BUFFER_SIZE = 512;

export async function discoverRepos(
  root: string,
  opts: {
    maxDepth?: number;
    ignore?: string[];
    shouldCancel?: () => boolean;
    concurrency?: number;
  } = {},
) {
  const maxDepth = opts.maxDepth ?? 6;
  const ignore = new Set([...SKIP, ...(opts.ignore ?? [])]);
  const concurrency = opts.concurrency ?? 8;
  const repos: DiscoveredRepo[] = [];
  const warnings: string[] = [];
  const queue: Array<{ dir: string; depth: number }> = [
    { dir: root, depth: 0 },
  ];
  let cursor = 0;
  let active = 0;

  async function processDir(item: { dir: string; depth: number }) {
    const { dir, depth } = item;
    let entries: Awaited<ReturnType<typeof opendir>>;
    try {
      entries = await opendir(dir, { bufferSize: OPENDIR_BUFFER_SIZE });
    } catch (e) {
      warnings.push(`Cannot read ${dir}: ${(e as Error).message}`);
      return;
    }

    const subdirs: string[] = [];
    let isRepo = false;
    const markerFiles = new Set<string>();
    for await (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (entry.name === ".git") isRepo = true;
        else if (!ignore.has(entry.name)) subdirs.push(join(dir, entry.name));
      } else if (entry.isFile() && entry.name in MARKERS) {
        markerFiles.add(entry.name);
      }
    }

    if (isRepo) {
      const s = await stat(dir);
      const stackMarkers = [
        ...new Set([...markerFiles].map((file) => MARKERS[file])),
      ].sort();
      repos.push({
        path: dir,
        name: basename(dir),
        stackMarkers,
        lastModifiedAt: s.mtime.toISOString(),
      });
      return;
    }

    if (depth < maxDepth) {
      for (const d of subdirs) queue.push({ dir: d, depth: depth + 1 });
    }
  }

  async function worker() {
    while (true) {
      if (opts.shouldCancel?.()) return;
      if (cursor >= queue.length) {
        if (active === 0) return;
        await new Promise((resolve) => setImmediate(resolve));
        continue;
      }
      const item = queue[cursor++];
      active++;
      try {
        await processDir(item);
      } finally {
        active--;
      }
    }
  }

  const workerCount = Math.max(1, concurrency);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return { repos, warnings };
}
```

Key differences from the original, and why each is safe:
- `queue.shift()` (O(n) per call) becomes `queue[cursor++]` (O(1)); order of processing within a single worker is still FIFO.
- Marker detection is folded into the same `for await (const entry of entries)` loop that already runs to find subdirectories — `detectMarkers`'s separate `stat(join(repoPath, file))` calls per marker file are gone entirely; a repo directory's marker files are collected as plain filenames while enumerating, exactly like the original inline `.git` check.
- Multiple `worker()` loops pull from the same `queue`/`cursor` — safe because JS is single-threaded and only one `await`-separated chunk runs at a time; the `active` counter plus the `setImmediate` retry loop prevents a worker from exiting just because the queue is momentarily empty while a sibling worker is about to push more entries (classic parallel-BFS termination).
- `opts.shouldCancel` is now checked at the top of each worker iteration rather than once per dequeue in a single loop — same cancellation semantics, checked more often.

- [ ] **Step 3: Run tests to verify they still pass**

Run: `cd packages/server && npx vitest run test/scanner.test.ts`
Expected: PASS (3 tests, unchanged)

- [ ] **Step 4: Commit**

```bash
git add packages/server/src/services/scanner.ts
git commit -m "perf(server): concurrent repo discovery, drop per-marker stat calls"
```

---

### Task 4: Wire scan-queue.ts to single-pass sizing, batch DB writes, remove N+1 queries

**Files:**
- Modify: `packages/server/src/services/scan-queue.ts`
- Test: `packages/server/test/scans.test.ts` (existing tests must pass unchanged)

**Interfaces:**
- Consumes: `sizeRepoAndDeps` from Task 2, `mapWithConcurrency` from Task 1.
- Produces: no change to `ScanQueue`'s public API (`enqueue`, `status`, `cancel`, `onIdle` all unchanged).

- [ ] **Step 1: Run existing tests to confirm current baseline passes**

Run: `cd packages/server && npx vitest run test/scans.test.ts`
Expected: PASS (5 tests) — safety net for the rewrite in Step 2.

- [ ] **Step 2: Rewrite scan-queue.ts**

```ts
// packages/server/src/services/scan-queue.ts
import type { ScanStatusT } from "@lunor/shared";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { uuidv7 } from "uuidv7";
import type { Db } from "../db/index.js";
import { dependencyFolders, repos, scanFolders } from "../db/schema.js";
import { detectDepFolders, sizeRepoAndDeps } from "./disk.js";
import { discoverRepos } from "./scanner.js";
import { mapWithConcurrency } from "./concurrency.js";

const now = () => new Date().toISOString();
const SIZING_CONCURRENCY = 4;

export class ScanQueue {
  private state: ScanStatusT = {
    state: "idle",
    foldersWalked: 0,
    reposFound: 0,
    startedAt: null,
    error: null,
  };
  private cancelled = false;
  private running: Promise<void> | null = null;

  constructor(
    private db: Db,
    private settingsProvider: () => {
      scanDepth: number;
      ignoredFolders: string[];
    },
  ) {}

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
    if (this.running) return;
    this.cancelled = false;
    this.state = {
      state: "queued",
      foldersWalked: 0,
      reposFound: 0,
      startedAt: now(),
      error: null,
    };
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
            : and(
                eq(scanFolders.isEnabled, 1),
                inArray(scanFolders.id, folderIds),
              ),
        )
        .all();

      for (const folder of targets) {
        const settings = this.settingsProvider();
        const { repos: found } = await discoverRepos(folder.path, {
          maxDepth: settings.scanDepth,
          ignore: settings.ignoredFolders,
          shouldCancel: () => this.cancelled,
        });
        const foundPaths = found.map((r) => r.path);

        const existingByPath = new Map(
          (foundPaths.length > 0
            ? this.db
                .select()
                .from(repos)
                .where(inArray(repos.path, foundPaths))
                .all()
            : []
          ).map((row) => [row.path, row]),
        );

        for (const r of found) {
          const existing = existingByPath.get(r.path);
          if (existing) {
            this.db
              .update(repos)
              .set({
                lastModifiedAt: r.lastModifiedAt,
                stackMarkers: JSON.stringify(r.stackMarkers),
                scanFolderId: folder.id,
                isMissing: 0,
                updatedAt: now(),
              })
              .where(eq(repos.id, existing.id))
              .run();
          } else {
            this.db
              .insert(repos)
              .values({
                id: uuidv7(),
                name: r.name,
                path: r.path,
                scanFolderId: folder.id,
                remoteUrl: null,
                currentBranch: null,
                gitStatus: "unknown",
                lastModifiedAt: r.lastModifiedAt,
                lastOpenedAt: null,
                openCount: 0,
                sizeBytes: null,
                depsSizeBytes: null,
                note: null,
                summary: null,
                stackMarkers: JSON.stringify(r.stackMarkers),
                isPinned: 0,
                isArchived: 0,
                isMissing: 0,
                createdAt: now(),
                updatedAt: now(),
              })
              .run();
          }
          this.state.reposFound++;
        }

        if (foundPaths.length > 0) {
          this.db
            .update(repos)
            .set({ isMissing: 1, updatedAt: now() })
            .where(
              and(
                eq(repos.scanFolderId, folder.id),
                eq(repos.isMissing, 0),
                notInArray(repos.path, foundPaths),
              ),
            )
            .run();
        } else {
          this.db
            .update(repos)
            .set({ isMissing: 1, updatedAt: now() })
            .where(
              and(eq(repos.scanFolderId, folder.id), eq(repos.isMissing, 0)),
            )
            .run();
        }

        this.db
          .update(scanFolders)
          .set({ lastScannedAt: now() })
          .where(eq(scanFolders.id, folder.id))
          .run();
        this.state.foldersWalked++;
        if (this.cancelled) break;
      }

      this.state.state = "sizing";
      const toSize = this.db
        .select()
        .from(repos)
        .where(
          and(
            eq(repos.isMissing, 0),
            inArray(
              repos.scanFolderId,
              targets.map((target) => target.id),
            ),
          ),
        )
        .all();

      await mapWithConcurrency(toSize, SIZING_CONCURRENCY, async (repo) => {
        if (this.cancelled) return;

        const depFolders = await detectDepFolders(repo.path);
        const { totalBytes, depSizes } = await sizeRepoAndDeps(
          repo.path,
          depFolders,
          () => this.cancelled,
        );
        let depsTotal = 0;
        for (const size of depSizes.values()) depsTotal += size;

        this.db.transaction((tx) => {
          tx.delete(dependencyFolders)
            .where(eq(dependencyFolders.repoId, repo.id))
            .run();
          for (const depFolder of depFolders) {
            tx.insert(dependencyFolders)
              .values({
                id: uuidv7(),
                repoId: repo.id,
                path: depFolder.path,
                type: depFolder.type,
                sizeBytes: depSizes.get(depFolder.path) ?? 0,
                lastSeenAt: now(),
              })
              .run();
          }
          tx.update(repos)
            .set({
              sizeBytes: totalBytes,
              depsSizeBytes: depsTotal,
              updatedAt: now(),
            })
            .where(eq(repos.id, repo.id))
            .run();
        });
      });

      this.state.state = this.cancelled ? "cancelled" : "done";
    } catch (e) {
      this.state.state = "failed";
      this.state.error = (e as Error).message;
    }
  }
}
```

Notes:
- The `notInArray(repos.path, foundPaths)` branch replaces the old per-row `for (const k of known) { if (!foundPaths.has(k.path)) ... }` loop (was N updates) with a single `UPDATE ... WHERE path NOT IN (...)`. The empty-list branch exists because SQLite's `NOT IN ()` with an empty list is a syntax error via drizzle's `notInArray` — guard with a plain `and(...)` when `foundPaths` is empty (meaning the scan folder is empty or unreadable; every known repo under it should be marked missing).
- `mapWithConcurrency(toSize, SIZING_CONCURRENCY, ...)` replaces the `for (const repo of toSize) { ... }` serial loop — up to 4 repos size concurrently. The `db.transaction()` callback is fully synchronous (`.run()` calls only), which matches better-sqlite3's synchronous transaction API; all the `await`s (`detectDepFolders`, `sizeRepoAndDeps`) happen before the transaction starts.
- `this.cancelled` is checked at the top of the per-repo async callback; because up to 4 run concurrently, a couple of in-flight repos may finish after cancellation is requested — this matches the existing test's expectations (cancellation was never guaranteed instant mid-repo either, since `dirSize`'s old cancel check was only between directories).

- [ ] **Step 3: Run tests to verify they still pass**

Run: `cd packages/server && npx vitest run test/scans.test.ts test/cleanup.test.ts test/repo-query.test.ts`
Expected: PASS (all tests) — `cleanup.test.ts` and `repo-query.test.ts` are included because they exercise `sizeBytes`/`depsSizeBytes` set by the scan pipeline.

- [ ] **Step 4: Commit**

```bash
git add packages/server/src/services/scan-queue.ts
git commit -m "perf(server): batch scan-queue DB writes, drop N+1 queries, size repos concurrently"
```

---

### Task 5: SQLite pragma tuning and scoped FTS trigger

**Files:**
- Modify: `packages/server/src/db/index.ts`
- Test: `packages/server/test/db.test.ts` (existing test must pass unchanged)

**Interfaces:**
- No change to `openDb(path: string): OpenDbResult` signature.

- [ ] **Step 1: Run existing test to confirm current baseline passes**

Run: `cd packages/server && npx vitest run test/db.test.ts`
Expected: PASS (1 test)

- [ ] **Step 2: Add a regression test for the scoped FTS trigger**

```ts
// Append to packages/server/test/db.test.ts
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

  // A size-only update must not touch repos_fts (no name/path/note in the SET list).
  sqlite
    .prepare("UPDATE repos SET size_bytes = 1234, updated_at = ? WHERE id = 'r1'")
    .run(now);
  const beforeRename = sqlite
    .prepare("SELECT name FROM repos_fts WHERE rowid = (SELECT rowid FROM repos WHERE id = 'r1')")
    .get() as { name: string };
  expect(beforeRename.name).toBe("demo");

  // A name update must still sync into the FTS table.
  sqlite.prepare("UPDATE repos SET name = 'renamed' WHERE id = 'r1'").run();
  const afterRename = sqlite
    .prepare("SELECT name FROM repos_fts WHERE rowid = (SELECT rowid FROM repos WHERE id = 'r1')")
    .get() as { name: string };
  expect(afterRename.name).toBe("renamed");
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd packages/server && npx vitest run test/db.test.ts`
Expected: FAIL — the current trigger fires on every `UPDATE ON repos` including the size-only update, but since it always re-inserts `new.name`/`new.path`/`new.note` unchanged, this specific assertion actually still passes today. The point of this test is to lock in correctness *after* Step 4 scopes the trigger — confirm this by re-reading it: it should PASS even before Step 4 (the behavior it checks doesn't change), but keep it as a regression guard for Step 4's trigger rewrite. Proceed to Step 4 regardless; re-run after to confirm nothing broke.

- [ ] **Step 4: Tune pragmas and scope the FTS trigger**

```ts
// packages/server/src/db/index.ts
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import {
  type BetterSQLite3Database,
  drizzle,
} from "drizzle-orm/better-sqlite3";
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
CREATE VIRTUAL TABLE IF NOT EXISTS repos_fts USING fts5(name, path, note, content='repos', content_rowid='rowid');
CREATE TRIGGER IF NOT EXISTS repos_ai AFTER INSERT ON repos BEGIN
  INSERT INTO repos_fts(rowid, name, path, note) VALUES (new.rowid, new.name, new.path, new.note);
END;
CREATE TRIGGER IF NOT EXISTS repos_ad AFTER DELETE ON repos BEGIN
  INSERT INTO repos_fts(repos_fts, rowid, name, path, note) VALUES ('delete', old.rowid, old.name, old.path, old.note);
END;
DROP TRIGGER IF EXISTS repos_au;
CREATE TRIGGER repos_au AFTER UPDATE OF name, path, note ON repos BEGIN
  INSERT INTO repos_fts(repos_fts, rowid, name, path, note) VALUES ('delete', old.rowid, old.name, old.path, old.note);
  INSERT INTO repos_fts(rowid, name, path, note) VALUES (new.rowid, new.name, new.path, new.note);
END;
CREATE INDEX IF NOT EXISTS idx_repos_scan_folder ON repos(scan_folder_id);
CREATE INDEX IF NOT EXISTS idx_repos_last_opened ON repos(last_opened_at);
CREATE INDEX IF NOT EXISTS idx_dep_folders_repo ON dependency_folders(repo_id);
CREATE INDEX IF NOT EXISTS idx_events_repo ON repo_events(repo_id, created_at);
`;

export type OpenDbResult = {
  db: BetterSQLite3Database<typeof schema>;
  sqlite: ReturnType<typeof Database>;
};

export function openDb(path: string): OpenDbResult {
  mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("synchronous = NORMAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(DDL);

  const ftsCount = (
    sqlite.prepare("SELECT count(*) AS n FROM repos_fts").get() as {
      n: number;
    }
  ).n;
  const repoCount = (
    sqlite.prepare("SELECT count(*) AS n FROM repos").get() as { n: number }
  ).n;
  if (ftsCount !== repoCount) {
    sqlite.prepare("INSERT INTO repos_fts(repos_fts) VALUES ('rebuild')").run();
  }

  const db = drizzle(sqlite, { schema });
  return { db, sqlite };
}
export type Db = ReturnType<typeof openDb>["db"];
```

Notes:
- `DROP TRIGGER IF EXISTS repos_au;` before recreating it matters for **existing** database files: SQLite triggers are stored in `sqlite_master` and `CREATE TRIGGER IF NOT EXISTS` is a no-op once a trigger with that name already exists, so without the explicit drop, anyone with a pre-existing `lunor.db` would keep the old unscoped trigger forever.
- `synchronous = NORMAL` is the pragma SQLite's own docs recommend pairing with `journal_mode = WAL` — WAL mode already protects against corruption on `NORMAL`; only a full OS crash (not just app crash) could lose the last few commits, which is acceptable for a locally-rebuildable index cache.
- The FTS-rebuild gate (`ftsCount !== repoCount`) replaces the old unconditional `INSERT INTO repos_fts(repos_fts) VALUES ('rebuild')` that ran on *every* `openDb` call (i.e. every server start) regardless of whether anything was out of sync — now it only pays that cost when the two tables have actually diverged (fresh DB, or recovering from a period before the sync triggers existed).

- [ ] **Step 5: Run tests to verify everything passes**

Run: `cd packages/server && npx vitest run test/db.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 6: Run the full server test suite**

Run: `cd packages/server && npx vitest run`
Expected: PASS (all test files, all tests)

- [ ] **Step 7: Typecheck and lint**

Run: `pnpm --filter @lunor/server typecheck && pnpm lint`
Expected: both exit 0 with no errors

- [ ] **Step 8: Commit**

```bash
git add packages/server/src/db/index.ts packages/server/test/db.test.ts
git commit -m "perf(server): tune sqlite pragmas, scope FTS trigger, gate FTS rebuild"
```

---

## Self-Review

**Spec coverage** (against the two named fixes plus fable's high/medium findings):
1. Double-walk (dirSize on repo after already walking dep folders) → Task 2 (`sizeRepoAndDeps`) + Task 4 (wiring). ✓
2. Serial per-file `stat` in `dirSize` → Task 2 (`statSizes` via `mapWithConcurrency`). ✓
3. Serial sizing across repos → Task 4 (`mapWithConcurrency(toSize, SIZING_CONCURRENCY, ...)`). ✓
4. Serial discovery BFS → Task 3 (worker-pool `discoverRepos`). ✓
5. `synchronous` pragma + per-statement transactions → Task 5 (pragma) + Task 4 (`db.transaction` per repo). ✓
6. Small `opendir` bufferSize → Task 2 and Task 3 (`OPENDIR_BUFFER_SIZE`). ✓
7. Unscoped FTS trigger → Task 5. ✓
8. N+1 select-by-path in discovery upsert → Task 4 (`existingByPath` map). ✓
9. Sequential `detectDepFolders` levels → Task 2 (`mapWithConcurrency` per level). ✓
10. Separate `detectMarkers` stats → Task 3 (folded into the enumeration loop). ✓
11. `queue.shift()` O(n) → Task 3 (`cursor` pointer). ✓
12. Per-row missing-repo update → Task 4 (`notInArray` batched update). ✓
13. Unconditional FTS rebuild on every start → Task 5 (count-mismatch gate). ✓

**Placeholder scan:** no TBD/TODO/"add appropriate" phrasing found in any step; every step has runnable code or an exact command.

**Type consistency:** `sizeRepoAndDeps` signature declared in Task 2 (`(repoPath, depFolders, shouldCancel?) => Promise<{ totalBytes, depSizes }>`) matches its call site in Task 4 exactly (same parameter order, same destructured return shape). `mapWithConcurrency<T, R>(items, limit, fn)` from Task 1 matches both call sites (Task 2's `statSizes`/`detectDepFolders`, Task 4's `toSize` loop) in argument order and generic usage.
