# Lunor Phase 4: Organization, Search, Side Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Notes, pins, archive flag, FTS5 search, filters and sorting on the server; the dashboard becomes the designed product - card sections, virtualized All Repos list with grid toggle, click side panel, URL-persisted state, keyboard navigation.

**Architecture:** Server: `PATCH /api/repos/:id` (note/pin/archive), FTS5 virtual table + triggers added in `openDb`, query-string-driven `GET /api/repos` (q, filter, sort), index-removal endpoint for missing repos. Web: `RepoCard`, `RepoList` (virtualized), `SidePanel`, `FilterBar` components; search params via TanStack Router.

**Tech Stack:** adds `@tanstack/react-virtual@^3` to `@lunor/web`. No new server dependencies (FTS5 ships inside better-sqlite3's bundled SQLite).

## Global Constraints

Phase 1-3 headers apply. Additions:

- Filter names in UI copy exactly match PRD Use Case 9 canonical list.
- Filter/sort/search/panel state lives in the URL query string (`?q=&filter=&sort=&repo=`), shareable and refresh-safe.
- Optimistic updates for pin/note/archive with rollback toast on failure (design.md Section 2); all disk-touching actions stay pessimistic.

## Existing interfaces consumed

- `repoToDto`, guard, `activityOf`/`isCleanupCandidate` (Phase 3), `DeleteDepsDialog`, router (Phase 3), `toast`.
- `repos` table columns `note`, `isPinned`, `isArchived`, `isMissing` (Phase 1 schema, so far unused).

---

### Task 1: Repo PATCH (note, pin, archive)

**Files:**
- Modify: `packages/shared/src/index.ts`, `packages/server/src/routes/repos.ts`
- Test: `packages/server/test/repo-patch.test.ts`

**Interfaces:**
- Produces (shared): `UpdateRepoBody = z.object({ note: z.string().max(2000).nullable().optional(), isPinned: z.boolean().optional(), isArchived: z.boolean().optional() })`.
- Produces (server): `PATCH /api/repos/:id` → updated `RepoT`; archiving records a `repo_archived` / `repo_unarchived` event.

- [ ] **Step 1: Failing test**

`packages/server/test/repo-patch.test.ts`:
```ts
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

async function seeded() {
  const app = buildApp({ dbPath: tmpDb() });
  const root = mkdtempSync(join(tmpdir(), "lunor-p-"));
  mkdirSync(join(root, "proj", ".git"), { recursive: true });
  await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: root } });
  await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
  await app.scanQueue.onIdle();
  return { app, repo: (await app.inject({ method: "GET", url: "/api/repos" })).json()[0] };
}

describe("PATCH /api/repos/:id", () => {
  it("sets and clears note, toggles pin and archive", async () => {
    const { app, repo } = await seeded();
    let r = await app.inject({ method: "PATCH", url: `/api/repos/${repo.id}`, payload: { note: "RAG experiment, keep", isPinned: true } });
    expect(r.json().note).toBe("RAG experiment, keep");
    expect(r.json().isPinned).toBe(true);
    r = await app.inject({ method: "PATCH", url: `/api/repos/${repo.id}`, payload: { note: null, isArchived: true } });
    expect(r.json().note).toBe(null);
    expect(r.json().isArchived).toBe(true);
  });
  it("404 on unknown id, 400 on oversized note", async () => {
    const { app, repo } = await seeded();
    expect((await app.inject({ method: "PATCH", url: "/api/repos/0192aaaa-aaaa-7aaa-aaaa-aaaaaaaaaaaa", payload: { isPinned: true } })).statusCode).toBe(404);
    expect((await app.inject({ method: "PATCH", url: `/api/repos/${repo.id}`, payload: { note: "x".repeat(3000) } })).statusCode).toBe(400);
  });
});
```

- [ ] **Step 2: Run, verify fail.**

- [ ] **Step 3: Implement**

Shared append:
```ts
export const UpdateRepoBody = z.object({
  note: z.string().max(2000).nullable().optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});
```

In `routes/repos.ts` add inside `repoRoutes`:
```ts
app.patch("/api/repos/:id", async (req) => {
  const { id } = req.params as { id: string };
  const body = UpdateRepoBody.parse(req.body);
  const row = app.db.select().from(repos).where(eq(repos.id, id)).get();
  if (!row) throw new ApiError(404, "NOT_FOUND", "Repository not found");
  const set: Record<string, unknown> = { updatedAt: new Date().toISOString() };
  if (body.note !== undefined) set.note = body.note;
  if (body.isPinned !== undefined) set.isPinned = body.isPinned ? 1 : 0;
  if (body.isArchived !== undefined) {
    set.isArchived = body.isArchived ? 1 : 0;
    app.db.insert(repoEvents).values({
      id: uuidv7(), repoId: id, eventType: body.isArchived ? "repo_archived" : "repo_unarchived",
      metadataJson: null, createdAt: new Date().toISOString(),
    }).run();
  }
  app.db.update(repos).set(set).where(eq(repos.id, id)).run();
  return repoToDto(app.db.select().from(repos).where(eq(repos.id, id)).get()!);
});
```
(Imports to add in that file: `eq` from drizzle-orm, `UpdateRepoBody` from shared, `ApiError` from `../app.js`, `repoEvents` from schema, `uuidv7`.)

- [ ] **Step 4: Run, verify pass.** **Step 5: Commit** - `git commit -am "feat(server): repo patch - note, pin, archive"`

---

### Task 2: FTS5 search + repo list query params

**Files:**
- Modify: `packages/server/src/db/index.ts` (FTS DDL + triggers), `packages/server/src/routes/repos.ts`
- Test: `packages/server/test/repo-query.test.ts`

**Interfaces:**
- Produces: `GET /api/repos?q=<text>&filter=<name>&sort=<name>&folder=<scanFolderId>` - all params optional, combinable. `folder` restricts results to one scan folder (PRD acceptance criterion 6); apply as `rows = rows.filter(r => r.scanFolderId === folder)` before the named filter. The web FilterBar (Task 4) gets a scan-folder `<select>` (options from `["scan-folders"]` query, "All folders" default) writing `folder` to search params.
  Filters: `all` (default), `pinned`, `recently-opened` (14d), `recently-modified` (14d), `stale`, `heavy` (sizeBytes > 1 GB), `cleanup-candidates`, `archived`, `no-remote`, `dirty`, `missing`.
  Sorts: `recently-modified` (default), `recently-opened`, `size`, `deps-size`, `name`, `least-recently-opened`, `most-opened`.
  Default view (`all`) excludes archived repos; the `archived` filter shows them.
- FTS5 table `repos_fts(name, path, note)` content-synced via triggers; `q` uses `MATCH` with a trailing-`*` prefix query; falls back to `LIKE` when the query contains FTS operators.

- [ ] **Step 1: Failing test**

`packages/server/test/repo-query.test.ts`:
```ts
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

const tmpDb = () => join(mkdtempSync(join(tmpdir(), "lunor-")), "t.db");

async function seeded() {
  const app = buildApp({ dbPath: tmpDb() });
  const root = mkdtempSync(join(tmpdir(), "lunor-q-"));
  for (const name of ["alpha-api", "beta-web"]) mkdirSync(join(root, name, ".git"), { recursive: true });
  await app.inject({ method: "POST", url: "/api/scan-folders", payload: { path: root } });
  await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
  await app.scanQueue.onIdle();
  const repos = (await app.inject({ method: "GET", url: "/api/repos" })).json();
  return { app, repos };
}

describe("repo query", () => {
  it("searches name via fts", async () => {
    const { app } = await seeded();
    const res = (await app.inject({ method: "GET", url: "/api/repos?q=alpha" })).json();
    expect(res.map((r: any) => r.name)).toEqual(["alpha-api"]);
  });
  it("searches note content after patch", async () => {
    const { app, repos } = await seeded();
    await app.inject({ method: "PATCH", url: `/api/repos/${repos[1].id}`, payload: { note: "pgvector retriever demo" } });
    const res = (await app.inject({ method: "GET", url: "/api/repos?q=pgvector" })).json();
    expect(res.map((r: any) => r.name)).toEqual(["beta-web"]);
  });
  it("archived excluded from default, shown by filter; pinned filter works", async () => {
    const { app, repos } = await seeded();
    await app.inject({ method: "PATCH", url: `/api/repos/${repos[0].id}`, payload: { isArchived: true } });
    await app.inject({ method: "PATCH", url: `/api/repos/${repos[1].id}`, payload: { isPinned: true } });
    expect((await app.inject({ method: "GET", url: "/api/repos" })).json()).toHaveLength(1);
    expect((await app.inject({ method: "GET", url: "/api/repos?filter=archived" })).json().map((r: any) => r.name)).toEqual(["alpha-api"]);
    expect((await app.inject({ method: "GET", url: "/api/repos?filter=pinned" })).json().map((r: any) => r.name)).toEqual(["beta-web"]);
  });
  it("sort=name is alphabetical", async () => {
    const { app } = await seeded();
    const res = (await app.inject({ method: "GET", url: "/api/repos?sort=name" })).json();
    expect(res.map((r: any) => r.name)).toEqual(["alpha-api", "beta-web"]);
  });
});
```

- [ ] **Step 2: Run, verify fail.**

- [ ] **Step 3: Implement FTS in `openDb`** - append to the `DDL` constant in `db/index.ts`:

```sql
CREATE VIRTUAL TABLE IF NOT EXISTS repos_fts USING fts5(name, path, note, content='repos', content_rowid='rowid');
CREATE TRIGGER IF NOT EXISTS repos_ai AFTER INSERT ON repos BEGIN
  INSERT INTO repos_fts(rowid, name, path, note) VALUES (new.rowid, new.name, new.path, new.note);
END;
CREATE TRIGGER IF NOT EXISTS repos_ad AFTER DELETE ON repos BEGIN
  INSERT INTO repos_fts(repos_fts, rowid, name, path, note) VALUES ('delete', old.rowid, old.name, old.path, old.note);
END;
CREATE TRIGGER IF NOT EXISTS repos_au AFTER UPDATE ON repos BEGIN
  INSERT INTO repos_fts(repos_fts, rowid, name, path, note) VALUES ('delete', old.rowid, old.name, old.path, old.note);
  INSERT INTO repos_fts(rowid, name, path, note) VALUES (new.rowid, new.name, new.path, new.note);
END;
```

- [ ] **Step 4: Implement query handling** - replace the `GET /api/repos` handler:

```ts
const FILTERS = ["all", "pinned", "recently-opened", "recently-modified", "stale", "heavy", "cleanup-candidates", "archived", "no-remote", "dirty", "missing"] as const;
const SORTS = ["recently-modified", "recently-opened", "size", "deps-size", "name", "least-recently-opened", "most-opened"] as const;

app.get("/api/repos", async (req) => {
  const { q, filter = "all", sort = "recently-modified" } = req.query as { q?: string; filter?: string; sort?: string };
  if (!FILTERS.includes(filter as any)) throw new ApiError(400, "VALIDATION", `Unknown filter: ${filter}`);
  if (!SORTS.includes(sort as any)) throw new ApiError(400, "VALIDATION", `Unknown sort: ${sort}`);

  let rows = app.db.select().from(repos).where(isNotNull(repos.scanFolderId)).all();

  if (q && q.trim()) {
    const safe = q.replace(/['"*()]/g, " ").trim();
    if (safe) {
      const ids = new Set(
        app.sqlite.prepare(
          "SELECT r.id FROM repos_fts f JOIN repos r ON r.rowid = f.rowid WHERE repos_fts MATCH ?",
        ).all(safe.split(/\s+/).map((t) => `${t}*`).join(" ")).map((x: any) => x.id),
      );
      rows = rows.filter((r) => ids.has(r.id));
    }
  }

  const DAY = 86_400_000;
  const recent = (iso: string | null) => iso !== null && Date.now() - Date.parse(iso) <= 14 * DAY;
  const byFilter: Record<string, (r: typeof rows[number]) => boolean> = {
    all: (r) => r.isArchived === 0,
    pinned: (r) => r.isPinned === 1 && r.isArchived === 0,
    "recently-opened": (r) => recent(r.lastOpenedAt) && r.isArchived === 0,
    "recently-modified": (r) => recent(r.lastModifiedAt) && r.isArchived === 0,
    stale: (r) => activityOf(r) === "stale" && r.isArchived === 0,
    heavy: (r) => (r.sizeBytes ?? 0) > 1e9 && r.isArchived === 0,
    "cleanup-candidates": (r) => isCleanupCandidate(r) && r.isArchived === 0,
    archived: (r) => r.isArchived === 1,
    "no-remote": (r) => r.remoteUrl === null && r.isArchived === 0,
    dirty: (r) => r.gitStatus === "dirty" && r.isArchived === 0,
    missing: (r) => r.isMissing === 1,
  };
  rows = rows.filter(byFilter[filter]!);

  const ts = (iso: string | null) => (iso ? Date.parse(iso) : 0);
  const bySort: Record<string, (a: typeof rows[number], b: typeof rows[number]) => number> = {
    "recently-modified": (a, b) => ts(b.lastModifiedAt) - ts(a.lastModifiedAt),
    "recently-opened": (a, b) => ts(b.lastOpenedAt) - ts(a.lastOpenedAt),
    size: (a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0),
    "deps-size": (a, b) => (b.depsSizeBytes ?? 0) - (a.depsSizeBytes ?? 0),
    name: (a, b) => a.name.localeCompare(b.name),
    "least-recently-opened": (a, b) => ts(a.lastOpenedAt) - ts(b.lastOpenedAt),
    "most-opened": (a, b) => b.openCount - a.openCount,
  };
  return rows.sort(bySort[sort]!).map(repoToDto);
});
```
(Imports: `activityOf`, `isCleanupCandidate` from classification.)
In-memory filter/sort over ≤ a few thousand rows is well inside the 200 ms budget; FTS narrows the candidate set first.

- [ ] **Step 5: Run, verify pass (all server tests).** **Step 6: Commit** - `git commit -am "feat(server): fts5 search, filters, sorting on repo list"`

---

### Task 3: Remove missing repo from index (UX-7)

**Files:**
- Modify: `packages/server/src/routes/repos.ts`
- Test: append to `packages/server/test/repo-patch.test.ts`

**Interfaces:**
- Produces: `DELETE /api/repos/:id/index` → 204. Refuses (409 STILL_EXISTS) when the path still exists on disk - this endpoint is for clearing dead index rows only, never a disk operation. Cascades: deletes the repo's `dependency_folders` and `repo_events` rows.

- [ ] **Step 1: Failing test** (append)

```ts
it("removes a missing repo from the index, refuses a live one", async () => {
  const { app, repo } = await seeded();
  expect((await app.inject({ method: "DELETE", url: `/api/repos/${repo.id}/index` })).statusCode).toBe(409);
  rmSync(repo.path, { recursive: true });
  await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
  await app.scanQueue.onIdle();
  expect((await app.inject({ method: "DELETE", url: `/api/repos/${repo.id}/index` })).statusCode).toBe(204);
  expect((await app.inject({ method: "GET", url: "/api/repos?filter=missing" })).json()).toHaveLength(0);
});
```
(add `rmSync` to fs imports)

- [ ] **Step 2: Run, verify fail.** **Step 3: Implement** in `repoRoutes`:

```ts
app.delete("/api/repos/:id/index", async (req, reply) => {
  const { id } = req.params as { id: string };
  const row = app.db.select().from(repos).where(eq(repos.id, id)).get();
  if (!row) throw new ApiError(404, "NOT_FOUND", "Repository not found");
  if (existsSync(row.path))
    throw new ApiError(409, "STILL_EXISTS", "Repository still exists on disk", "Use a rescan instead; index removal is only for vanished repos");
  app.db.delete(dependencyFolders).where(eq(dependencyFolders.repoId, id)).run();
  app.db.delete(repoEvents).where(eq(repoEvents.repoId, id)).run();
  app.db.delete(repos).where(eq(repos.id, id)).run();
  return reply.status(204).send();
});
```
(Imports: `existsSync` from node:fs, `dependencyFolders` from schema.)

- [ ] **Step 4: Run, verify pass.** **Step 5: Commit** - `git commit -am "feat(server): remove vanished repo from index (UX-7)"`

---

### Task 4: Dashboard rebuild - filter bar, sections, virtualized list, cards

**Files:**
- Create: `packages/web/src/components/RepoCard.tsx`, `packages/web/src/components/FilterBar.tsx`, `packages/web/src/components/RepoList.tsx`
- Modify: `packages/web/src/screens/Dashboard.tsx`, `packages/web/package.json` (add `@tanstack/react-virtual`)

**Interfaces:**
- Produces: Dashboard reads/writes `?q=&filter=&sort=` via router search params; sections per design.md (Pinned, Recently Modified, Recently Opened, Cleanup Candidates as horizontal card rows - each its own `/api/repos?filter=...&sort=...` query rendered with `RepoCard`; All Repos as `RepoList` honoring the URL params); card/list toggle persisted in `localStorage("lunor-view")`.
- `RepoCard` follows design.md card anatomy: status dot (activity), name 15px semibold, pin star toggle (optimistic), marker badges, one metadata line, actions hidden until hover/focus-within, click opens side panel (Task 5) via `?repo=<id>`.
- `RepoList`: 36 px rows via `useVirtualizer`, same columns as Phase 2 list plus pin star and note indicator dot; row click opens panel.

- [ ] **Step 1: Search params plumbing**

Route definition for `/` gains validation:
```ts
const indexRoute = createRoute({
  getParentRoute: () => rootRoute, path: "/", component: App,
  validateSearch: (s: Record<string, unknown>) => ({
    q: (s.q as string) ?? "", filter: (s.filter as string) ?? "all",
    sort: (s.sort as string) ?? "recently-modified", repo: (s.repo as string) ?? "",
  }),
});
```
Dashboard uses `indexRoute.useSearch()` + `useNavigate({ from: "/" })` to update params; the repos query key becomes `["repos", q, filter, sort]`, `queryFn` builds the query string. Search input (`/` shortcut focuses it) debounced 200 ms before navigating.

- [ ] **Step 2: FilterBar** - one chip per canonical filter; active chip uses accent border + `aria-pressed`; a sort `<select>` on the right. Chips write `filter` to search params.

- [ ] **Step 3: RepoCard**

```tsx
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { RepoT } from "@lunor/shared";
import { api } from "../api/client.js";
import { toast } from "./Toaster.js";

const dotColor = (r: RepoT) => r.isMissing ? "var(--warn)" : r.gitStatus === "dirty" ? "var(--warn)" : "var(--ok)";

export function RepoCard({ repo }: { repo: RepoT }) {
  const qc = useQueryClient();
  const navigate = useNavigate({ from: "/" });
  const pin = useMutation({
    mutationFn: () => api(`/api/repos/${repo.id}`, { method: "PATCH", body: JSON.stringify({ isPinned: !repo.isPinned }) }),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: ["repos"] });
      qc.setQueriesData({ queryKey: ["repos"] }, (old: RepoT[] | undefined) =>
        old?.map((r) => (r.id === repo.id ? { ...r, isPinned: !r.isPinned } : r)));
    },
    onError: (e) => { toast(e.message); qc.invalidateQueries({ queryKey: ["repos"] }); },
    onSettled: () => qc.invalidateQueries({ queryKey: ["repos"] }),
  });
  return (
    <div role="button" tabIndex={0} className="group w-64 shrink-0 rounded-lg p-4 cursor-pointer focus-visible:outline-2"
      style={{ background: "var(--surface-1)", border: "1px solid var(--border)", outlineColor: "var(--accent)" }}
      onClick={() => navigate({ search: (s) => ({ ...s, repo: repo.id }) })}
      onKeyDown={(e) => e.key === "Enter" && navigate({ search: (s) => ({ ...s, repo: repo.id }) })}>
      <div className="flex items-center gap-2">
        <span className="size-2 rounded-full" style={{ background: dotColor(repo) }} />
        <span className="font-semibold text-[15px] truncate flex-1" title={repo.path}>{repo.name}</span>
        <button aria-label={repo.isPinned ? "Unpin" : "Pin"}
          onClick={(e) => { e.stopPropagation(); pin.mutate(); }}
          style={{ color: repo.isPinned ? "var(--accent)" : "var(--text-2)" }}>
          {repo.isPinned ? "★" : "☆"}
        </button>
      </div>
      <div className="font-mono text-xs mt-1" style={{ color: "var(--text-2)" }}>{repo.stackMarkers.join(" · ") || " "}</div>
      <div className="font-mono text-xs mt-2" style={{ color: "var(--text-2)" }}>
        {rel(repo.lastModifiedAt)} · {fmtSize(repo.sizeBytes)}{repo.depsSizeBytes ? ` · deps ${fmtSize(repo.depsSizeBytes)}` : ""}
      </div>
    </div>
  );
}
```
(`rel` and `fmtSize` move to a shared `packages/web/src/lib/format.ts` and are imported everywhere - remove the copies in Dashboard/Cleanup.)

- [ ] **Step 4: RepoList with `useVirtualizer`** - container `overflow-auto` with fixed height, `estimateSize: () => 36`; columns: dot, name, markers, modified (rel), size, deps, pin star, note dot (`repo.note` non-null → small accent dot with `title={repo.note}`), row actions from Phase 2, `Remove from index` button when `isMissing` (calls `DELETE /api/repos/:id/index`, invalidates). Grid toggle button switches All Repos between `RepoList` and a wrapping grid of `RepoCard`s; choice saved to `localStorage`.

- [ ] **Step 5: Sections** - four horizontal card rows above All Repos, each `overflow-x-auto`, driven by dedicated queries (`filter=pinned`, `filter=recently-modified`, `filter=recently-opened`, `filter=cleanup-candidates`, all `sort` defaults). A section with zero repos renders nothing (no empty husks).

- [ ] **Step 6: Verify in browser** - filters combine with search; URL round-trips on refresh; pin star updates instantly and rolls back on server kill; 1,000-repo fixture (script a temp dir with many fake repos) scrolls smoothly.

- [ ] **Step 7: Commit** - `git commit -am "feat(web): filter bar, card sections, virtualized list with grid toggle"`

---

### Task 5: Side panel

**Files:**
- Create: `packages/web/src/components/SidePanel.tsx`
- Modify: `packages/web/src/screens/Dashboard.tsx` (render when `?repo=` set)

**Interfaces:**
- Produces: 420 px right-side panel (slides in 240 ms, `prefers-reduced-motion` disables) showing: name + status dot, full path (click to copy, `navigator.clipboard`, "Copied" toast - the FR6 copy actions, frontend-only per D6), copy `cd` command, branch/remote when present, activity state word, size + deps breakdown (per-folder list from `/api/repos/:id/dep-folders`), note editor (textarea, save on blur via PATCH, optimistic), event history (last 10 from a new `GET /api/repos/:id/events`), all open actions, Clean button (opens `DeleteDepsDialog`), Archive/Unarchive toggle, `Remove from index` when missing. Esc and outside-click close (clear `?repo=`). Focus moves into the panel on open, returns to the trigger on close.
- Requires one tiny server addition: `GET /api/repos/:id/events` → last 10 `repo_events` rows, newest first (add to `routes/repos.ts` with a 3-line handler + guard on repo existence).

- [ ] **Step 1: Implement panel + events endpoint.** Archive toggle confirm dialog copy: "Archive hides the repo from the default view. Nothing on disk changes." (move-to-folder variant is Phase 5).

- [ ] **Step 2: Keyboard pass (UX-9)** - `/` focuses search; ArrowUp/Down move a `selectedIndex` over the flattened All Repos list rows (visible focus ring), Enter opens the panel for the selected repo, Esc closes panel. Implemented in Dashboard with a `useEffect` keydown listener that ignores events when a dialog/panel/input has focus (except Esc).

- [ ] **Step 3: Verify** - full keyboard journey: `/` → type → arrows → Enter → edit note → Esc; copy path works; archive hides repo from `all`, visible under `archived` filter.

- [ ] **Step 4: Commit** - `git commit -am "feat(web): repo side panel, copy actions, keyboard navigation"`

---

### Task 6: Phase 4 gate

- [ ] **Step 1: Server suite green** - `pnpm --filter @lunor/server test` (patch, query, index-removal, events tests all pass).
- [ ] **Step 2: Build + typecheck + lint** - `pnpm --filter @lunor/web build && pnpm typecheck && pnpm lint`.
- [ ] **Step 3: Manual walkthrough of PRD Use Cases 7 and 9** - note add/edit/delete + searchable; every canonical filter chip returns correct rows.
- [ ] **Step 4: Update `docs/lunor-ux-debt.md`** - UX-7, UX-9 shipped. **Commit** - `git commit -am "test: phase 4 gate"`.

## Phase 4 exit criteria

PRD Section 26 criteria 5, 6, 11, 12 satisfied; FR4, FR5, FR10 fully; FR6 copy actions done; FR8 mark-as-archived done.
