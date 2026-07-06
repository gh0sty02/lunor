# Lunor UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle Lunor's web UI to a Linear-quality dark dashboard (real type/color system, icons throughout), fix the nav layout shift between Dashboard/Cleanup, and add scan-folder management plus multi-folder filtering that were missing since Phase 2.

**Architecture:** Pure `packages/web` restyle plus a shared `AppHeader` component (replaces the per-screen header markup in `Dashboard.tsx`/`Cleanup.tsx`) and one small server-side change (`packages/server/src/routes/repos.ts` accepts a comma-separated `folder` query param instead of a single id). No new routes, no new DB tables, no routing library change.

**Tech Stack:** React 19, TanStack Router/Query, Tailwind v4 utility classes + CSS custom properties, `lucide-react` (icons, already installed), `@fontsource/inter` (new dependency, self-hosted font).

## Global Constraints

- No runtime network fetches for fonts/assets - `@fontsource/inter` ships woff2 files inside the npm package; import its CSS, don't link to a CDN.
- Keep the dark theme. No light mode, no theme toggle (per approved design decision).
- No new `/settings` route - folder management is a header popover (per approved design decision).
- Don't touch Cleanup's candidate ranking, Side Panel data flow, or delete/archive semantics - visual and structural nav/folder-filter changes only.
- Every task that touches `packages/web` ends with `pnpm --filter @lunor/web typecheck`, `pnpm --filter @lunor/web build`, and `pnpm lint` all green.
- Every task that touches `packages/server` ends with `pnpm --filter @lunor/server typecheck` and the relevant vitest file green.
- Do not launch the Playwright MCP browser during this work unless the user explicitly asks for a visual check in this session - use `pnpm build` + `curl`/`ctx_execute` fetch checks instead.

---

### Task 1: Server - multi-folder query filter

**Files:**
- Modify: `packages/server/src/routes/repos.ts:60-121`
- Test: `packages/server/test/repo-query.test.ts`

**Interfaces:**
- Produces: `GET /api/repos?folder=<id1>,<id2>` returns repos whose `scanFolderId` is in the given list. A single id (no comma) keeps working exactly as before. Empty/absent `folder` still means "no folder filter."

- [ ] **Step 1: Write the failing test**

Add to `packages/server/test/repo-query.test.ts` (after the existing `"sort=name is alphabetical"` test, before the closing `});`):

```ts
  it("folder filter accepts a comma-separated list of ids", async () => {
    const app = buildApp({ dbPath: tmpDb() });
    const rootA = mkdtempSync(join(tmpdir(), "lunor-qa-"));
    const rootB = mkdtempSync(join(tmpdir(), "lunor-qb-"));
    mkdirSync(join(rootA, "alpha-api", ".git"), { recursive: true });
    mkdirSync(join(rootB, "beta-web", ".git"), { recursive: true });
    const folderA = (
      await app.inject({
        method: "POST",
        url: "/api/scan-folders",
        payload: { path: rootA },
      })
    ).json();
    const folderB = (
      await app.inject({
        method: "POST",
        url: "/api/scan-folders",
        payload: { path: rootB },
      })
    ).json();
    await app.inject({ method: "POST", url: "/api/scan-folders/scan-all" });
    await app.scanQueue.onIdle();

    const both = (
      await app.inject({
        method: "GET",
        url: `/api/repos?folder=${folderA.id},${folderB.id}`,
      })
    )
      .json()
      .map((repo: { name: string }) => repo.name)
      .sort();
    expect(both).toEqual(["alpha-api", "beta-web"]);

    const onlyA = (
      await app.inject({
        method: "GET",
        url: `/api/repos?folder=${folderA.id}`,
      })
    )
      .json()
      .map((repo: { name: string }) => repo.name);
    expect(onlyA).toEqual(["alpha-api"]);
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/server && npx vitest run test/repo-query.test.ts -t "comma-separated"`
Expected: FAIL - `onlyA`/`both` don't match because the current filter does `row.scanFolderId === folder` against the whole comma-joined string, so nothing matches.

- [ ] **Step 3: Implement the minimal change**

In `packages/server/src/routes/repos.ts`, replace the `if (folder)` block (currently lines 119-121):

```ts
    if (folder) {
      rows = rows.filter((row) => row.scanFolderId === folder);
    }
```

with:

```ts
    if (folder) {
      const folderIds = folder.split(",").filter(Boolean);
      rows = rows.filter(
        (row) =>
          row.scanFolderId !== null && folderIds.includes(row.scanFolderId),
      );
    }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/server && npx vitest run test/repo-query.test.ts`
Expected: all tests in the file PASS (5 tests: the 4 existing plus the new one).

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/routes/repos.ts packages/server/test/repo-query.test.ts
git commit -m "feat(server): accept comma-separated folder ids in repos query"
```

---

### Task 2: Design tokens and Inter font

**Files:**
- Modify: `packages/web/package.json` (add dependency)
- Modify: `packages/web/src/index.css`

**Interfaces:**
- Produces: updated CSS custom properties (`--surface-3`, `--border-strong`, `--text-3`, `--accent-soft`, new `--accent`/`--ok`/`--warn`/--danger` values) that every later task's className/style references. Produces `body { font-family: "Inter", ... }` actually backed by loaded font files.

- [ ] **Step 1: Install the font package**

Run: `cd packages/web && pnpm add @fontsource/inter`
Expected: `packages/web/package.json` gains `"@fontsource/inter"` under `dependencies`.

- [ ] **Step 2: Update `packages/web/src/index.css`**

Replace the whole file with:

```css
@import "tailwindcss";
@import "@fontsource/inter/400.css";
@import "@fontsource/inter/500.css";
@import "@fontsource/inter/600.css";
@import "@fontsource/inter/700.css";

:root {
  --bg: #0a0a0b;
  --surface-1: #131316;
  --surface-2: #1c1c1f;
  --surface-3: #232326;
  --border: #26262b;
  --border-strong: #34343b;
  --text-1: #f2f2f3;
  --text-2: #9a9aa2;
  --text-3: #6e6e76;
  --accent: #5e6ad2;
  --accent-soft: rgba(94, 106, 210, 0.12);
  --ok: #4cc38a;
  --warn: #f2b94d;
  --danger: #f2555a;
  --header-h: 85px;
}
body {
  margin: 0;
  background: var(--bg);
  color: var(--text-1);
  font-family: "Inter", system-ui, sans-serif;
  font-size: 14px;
  line-height: 1.5;
}

* {
  box-sizing: border-box;
}

button,
input,
textarea,
select {
  color: inherit;
  font: inherit;
}

button {
  cursor: pointer;
}

a {
  color: inherit;
  text-decoration: none;
}

button,
a,
input,
select,
textarea,
[role="button"] {
  transition: border-color 150ms ease-out, background-color 150ms ease-out,
    color 150ms ease-out, opacity 150ms ease-out;
}

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation: none !important;
    transition: none !important;
  }
}
```

- [ ] **Step 3: Verify build picks up the font**

Run: `pnpm --filter @lunor/web build`
Expected: build succeeds; `packages/web/dist/assets/` contains new `.woff2` files copied in by the `@fontsource/inter` CSS imports.

- [ ] **Step 4: Commit**

```bash
git add packages/web/package.json packages/web/src/index.css pnpm-lock.yaml
git commit -m "feat(web): self-hosted Inter font and refined dark color tokens"
```

Note: every later task in this plan that references a color literal like `rgba(124, 140, 248, 0.12)` (the old accent tint) must instead use `var(--accent-soft)` - those literal occurrences are cleaned up in the tasks that touch each file (Tasks 5-8).

---

### Task 3: Shared `AppHeader` component (fixes nav layout shift)

**Files:**
- Create: `packages/web/src/components/AppHeader.tsx`
- Modify: `packages/web/src/screens/Dashboard.tsx:148-198` (replace inline header with `<AppHeader>`)
- Modify: `packages/web/src/screens/Cleanup.tsx:46-87` (replace inline header with `<AppHeader>`)

**Interfaces:**
- Produces: `AppHeader({ title, action }: { title: string; action?: React.ReactNode })` - renders the "Lunor" brand mark, the page title, nav links (`Dashboard` / `Cleanup`, active state computed from the router's current pathname via `useRouterState`), and a fixed-width trailing slot for `action` so the header never changes width between screens.
- Consumes: nothing from other tasks; `useRouterState` from `@tanstack/react-router` (already a project dependency).

- [ ] **Step 1: Create `packages/web/src/components/AppHeader.tsx`**

```tsx
import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";

export function AppHeader({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <header
      className="relative z-50 flex items-center justify-between px-6 py-5"
      style={{
        borderBottom: "1px solid var(--border)",
        background: "var(--bg)",
      }}
    >
      <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between">
        <div>
          <p
            className="text-xs uppercase tracking-[0.22em]"
            style={{ color: "var(--text-2)" }}
          >
            Lunor
          </p>
          <h1 className="text-xl font-semibold">{title}</h1>
        </div>
        <div className="flex items-center gap-4">
          <nav className="flex items-center gap-4 text-sm">
            <Link
              to="/"
              search={{
                q: "",
                filter: "all",
                sort: "recently-modified",
                folder: "",
                repo: "",
              }}
              style={{
                color: pathname === "/" ? "var(--accent)" : "var(--text-2)",
              }}
            >
              Dashboard
            </Link>
            <Link
              to="/cleanup"
              search={{ repo: "" }}
              style={{
                color:
                  pathname === "/cleanup" ? "var(--accent)" : "var(--text-2)",
              }}
            >
              Cleanup
            </Link>
          </nav>
          <div className="flex w-[124px] justify-end">{action}</div>
        </div>
      </div>
    </header>
  );
}
```

Note: the `Dashboard` link's `search` always resets query/filter/sort/folder/repo to defaults - this matches the current Cleanup.tsx behavior. This is a deliberate simplification (clicking "Dashboard" from anywhere returns to the default view) and is consistent with clicking "Cleanup" already resetting `repo`.

- [ ] **Step 2: Wire into `Dashboard.tsx`**

In `packages/web/src/screens/Dashboard.tsx`, add the import:

```ts
import { AppHeader } from "../components/AppHeader.js";
```

Replace the entire `<header>...</header>` block (lines 150-198) with:

```tsx
      <AppHeader
        title="Dashboard"
        action={
          <button
            type="button"
            onClick={() =>
              api("/api/scan-folders/scan-all", { method: "POST" })
            }
            className="rounded-xl px-4 py-2 text-sm font-medium hover:opacity-90"
            style={{ background: "var(--accent)", color: "var(--bg)" }}
          >
            Scan All
          </button>
        }
      />
```

Remove the now-unused `Link` import if `Link` is no longer referenced elsewhere in `Dashboard.tsx` (check remaining usages first - `Dashboard.tsx` uses `Link` only in the header being replaced, so remove `Link` from the `@tanstack/react-router` import line, keeping `useNavigate` and `useSearch`).

- [ ] **Step 3: Wire into `Cleanup.tsx`**

In `packages/web/src/screens/Cleanup.tsx`, add the import:

```ts
import { AppHeader } from "../components/AppHeader.js";
```

Replace the entire `<header>...</header>` block (lines 48-87) with:

```tsx
      <AppHeader title="Cleanup" />
```

Remove the now-unused `Link` import from `Cleanup.tsx` (it was only used in the replaced header).

- [ ] **Step 4: Typecheck and build**

Run: `pnpm --filter @lunor/web typecheck && pnpm --filter @lunor/web build`
Expected: both succeed with no errors about unused imports or missing `Link`/`AppHeader`.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/components/AppHeader.tsx packages/web/src/screens/Dashboard.tsx packages/web/src/screens/Cleanup.tsx
git commit -m "fix(web): shared AppHeader so nav never shifts between screens"
```

---

### Task 4: Folder management popover

**Files:**
- Create: `packages/web/src/components/FolderManager.tsx`
- Modify: `packages/web/src/components/AppHeader.tsx` (render the trigger button + popover)

**Interfaces:**
- Produces: `FolderManager()` - a self-contained component with its own open/closed state, an "Add Folder" trigger button, and a popover listing every scan folder with enable/disable toggle and remove. Uses `useQuery(["scan-folders"])` / mutations against the existing `POST /api/scan-folders`, `PATCH /api/scan-folders/:id`, `DELETE /api/scan-folders/:id` routes.
- Consumes: `api` from `../api/client.js`, `toast` from `./Toaster.js` (both already used elsewhere in the codebase with this exact import path convention).

- [ ] **Step 1: Create `packages/web/src/components/FolderManager.tsx`**

```tsx
import type { ScanFolderT } from "@lunor/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderPlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { toast } from "./Toaster.js";

export function FolderManager() {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();

  const folders = useQuery({
    queryKey: ["scan-folders"],
    queryFn: () => api<ScanFolderT[]>("/api/scan-folders"),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["scan-folders"] });
    qc.invalidateQueries({ queryKey: ["repos"] });
  };

  const add = useMutation({
    mutationFn: (p: string) =>
      api("/api/scan-folders", {
        method: "POST",
        body: JSON.stringify({ path: p }),
      }),
    onSuccess: () => {
      setPath("");
      invalidate();
      toast("Folder added.");
    },
    onError: (error) => toast(error.message),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isEnabled }: { id: string; isEnabled: boolean }) =>
      api(`/api/scan-folders/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isEnabled }),
      }),
    onSuccess: invalidate,
    onError: (error) => toast(error.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/api/scan-folders/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      invalidate();
      toast("Folder removed.");
    },
    onError: (error) => toast(error.message),
  });

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        className="flex items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm hover:border-[var(--accent)]"
        onClick={() => setOpen((v) => !v)}
      >
        <FolderPlus size={15} />
        Add Folder
      </button>
      {open ? (
        <div
          className="absolute right-0 top-full z-50 mt-2 w-96 rounded-2xl p-4"
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
          }}
        >
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (path.trim()) add.mutate(path.trim());
            }}
          >
            <input
              value={path}
              onChange={(event) => setPath(event.target.value)}
              placeholder="/home/you/projects"
              className="w-full rounded-lg px-3 py-2 font-mono text-xs hover:border-[var(--accent)]"
              style={{
                background: "var(--surface-1)",
                border: "1px solid var(--border)",
              }}
            />
            <button
              type="submit"
              className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium hover:opacity-90"
              style={{ background: "var(--accent)", color: "var(--bg)" }}
              disabled={add.isPending}
            >
              Add
            </button>
          </form>
          <ul className="mt-3 max-h-64 space-y-2 overflow-auto">
            {(folders.data ?? []).map((folder) => (
              <li
                key={folder.id}
                className="flex items-center gap-2 rounded-lg p-2 text-xs"
                style={{ background: "var(--surface-1)" }}
              >
                <span
                  className="min-w-0 flex-1 truncate font-mono"
                  title={folder.path}
                >
                  {folder.path}
                </span>
                <button
                  type="button"
                  className="shrink-0 rounded px-2 py-1"
                  style={{
                    color: folder.isEnabled ? "var(--ok)" : "var(--text-3)",
                  }}
                  title={folder.isEnabled ? "Disable" : "Enable"}
                  onClick={() =>
                    toggle.mutate({
                      id: folder.id,
                      isEnabled: !folder.isEnabled,
                    })
                  }
                >
                  {folder.isEnabled ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  className="shrink-0 rounded p-1 hover:bg-[var(--surface-3)]"
                  title="Remove folder"
                  onClick={() => remove.mutate(folder.id)}
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
            {(folders.data ?? []).length === 0 ? (
              <li className="p-2 text-xs" style={{ color: "var(--text-2)" }}>
                No scan folders yet.
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 2: Render it in `AppHeader.tsx`**

In `packages/web/src/components/AppHeader.tsx`, add the import:

```ts
import { FolderManager } from "./FolderManager.js";
```

Change the trailing slot from:

```tsx
          <div className="flex w-[124px] justify-end">{action}</div>
```

to:

```tsx
          <FolderManager />
          <div className="flex w-[124px] justify-end">{action}</div>
```

- [ ] **Step 3: Typecheck and build**

Run: `pnpm --filter @lunor/web typecheck && pnpm --filter @lunor/web build`
Expected: both succeed.

- [ ] **Step 4: Manual verification via curl**

Run:
```bash
pnpm --filter @lunor/server exec tsx src/cli.ts --port 3401 --db /tmp/lunor-folder-check.db --no-open &
sleep 1
curl -s -X POST http://localhost:3401/api/scan-folders -H 'content-type: application/json' -d '{"path":"/tmp"}'
curl -s http://localhost:3401/api/scan-folders
kill %1
```
Expected: first `curl` returns 201 with the new folder; second returns an array containing it. This confirms the same routes `FolderManager` calls are reachable; the component itself only needs the earlier typecheck/build pass since there's no unit test harness for React components in this repo (`packages/web` has no test runner configured - `test` script is `echo no-unit-tests`, confirmed in `package.json`).

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/components/FolderManager.tsx packages/web/src/components/AppHeader.tsx
git commit -m "feat(web): scan folder management popover in header"
```

---

### Task 5: Multi-select folder filter

**Files:**
- Create: `packages/web/src/components/FolderMultiSelect.tsx`
- Modify: `packages/web/src/components/FilterBar.tsx` (replace the single `<select>` for folders)
- Modify: `packages/web/src/screens/Dashboard.tsx` (folder query building already splits on the raw string - confirm it just passes `search.folder` through unchanged, since the server now parses comma-separated ids)

**Interfaces:**
- Produces: `FolderMultiSelect({ folders, value, onChange }: { folders: ScanFolderT[]; value: string; onChange: (value: string) => void })` - `value` and `onChange` carry the same comma-separated-ids string that already flows through `search.folder` and the `/api/repos?folder=` query param (Task 1). Selecting/deselecting a folder recomputes the comma-joined string and calls `onChange`.

- [ ] **Step 1: Create `packages/web/src/components/FolderMultiSelect.tsx`**

```tsx
import type { ScanFolderT } from "@lunor/shared";
import { Check, ChevronDown, FolderOpen } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function FolderMultiSelect({
  folders,
  value,
  onChange,
}: {
  folders: ScanFolderT[];
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const selected = value ? value.split(",").filter(Boolean) : [];

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const toggle = (id: string) => {
    const next = selected.includes(id)
      ? selected.filter((existing) => existing !== id)
      : [...selected, id];
    onChange(next.join(","));
  };

  const label =
    selected.length === 0
      ? "All folders"
      : selected.length === 1
        ? "1 folder"
        : `${selected.length} folders`;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm hover:border-[var(--accent)]"
        style={{
          background: "var(--surface-2)",
          border: "1px solid var(--border)",
        }}
        onClick={() => setOpen((v) => !v)}
      >
        <FolderOpen size={15} style={{ color: "var(--text-2)" }} />
        {label}
        <ChevronDown size={14} style={{ color: "var(--text-2)" }} />
      </button>
      {open ? (
        <div
          className="absolute left-0 top-full z-50 mt-2 w-72 rounded-xl p-2"
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
          }}
        >
          {folders.length === 0 ? (
            <p className="p-2 text-xs" style={{ color: "var(--text-2)" }}>
              No scan folders yet.
            </p>
          ) : (
            folders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                className="flex w-full items-center gap-2 rounded-lg p-2 text-left text-xs hover:bg-[var(--surface-3)]"
                onClick={() => toggle(folder.id)}
              >
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                  style={{
                    borderColor: selected.includes(folder.id)
                      ? "var(--accent)"
                      : "var(--border-strong)",
                    background: selected.includes(folder.id)
                      ? "var(--accent)"
                      : "transparent",
                  }}
                >
                  {selected.includes(folder.id) ? (
                    <Check size={11} color="var(--bg)" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono">
                  {folder.path}
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 2: Replace the folder `<select>` in `FilterBar.tsx`**

Add the import at the top of `packages/web/src/components/FilterBar.tsx`:

```ts
import { FolderMultiSelect } from "./FolderMultiSelect.js";
```

Replace this block (the first `<select>` in the file):

```tsx
          <select
            value={search.folder}
            onChange={(event) => onFolderChange(event.target.value)}
            className="rounded-xl px-3 py-3 text-sm hover:border-[var(--accent)]"
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
            }}
          >
            <option value="">All folders</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.path}
              </option>
            ))}
          </select>
```

with:

```tsx
          <FolderMultiSelect
            folders={folders}
            value={search.folder}
            onChange={onFolderChange}
          />
```

- [ ] **Step 3: Confirm `Dashboard.tsx` needs no change for the query itself**

Read `packages/web/src/screens/Dashboard.tsx` around the `repos` query (`if (search.folder) params.set("folder", search.folder);`) - it already passes `search.folder` through as an opaque string, so a comma-joined multi-id value flows through unchanged. No edit needed here; this step is a verification read, not a code change.

- [ ] **Step 4: Typecheck and build**

Run: `pnpm --filter @lunor/web typecheck && pnpm --filter @lunor/web build`
Expected: both succeed.

- [ ] **Step 5: Commit**

```bash
git add packages/web/src/components/FolderMultiSelect.tsx packages/web/src/components/FilterBar.tsx
git commit -m "feat(web): multi-select folder filter"
```

---

### Task 6: FilterBar redesign - icons, top-3 + overflow, input polish

**Files:**
- Modify: `packages/web/src/components/FilterBar.tsx`

**Interfaces:**
- No exported interface changes - `FilterBar`'s props stay identical to what `Dashboard.tsx` already passes.

- [ ] **Step 1: Add icon map and split filters into primary/overflow**

In `packages/web/src/components/FilterBar.tsx`, add near the top (after the existing `LABELS` map):

```ts
import {
  Archive,
  AlertTriangle,
  Clock,
  Flame,
  GitBranch,
  HardDrive,
  LayoutGrid,
  Link2Off,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { ComponentType } from "react";

const PRIMARY_FILTERS = ["all", "pinned", "stale"] as const;

const ICONS: Record<(typeof FILTERS)[number], ComponentType<{ size?: number }>> = {
  all: LayoutGrid,
  pinned: Star,
  "recently-opened": Clock,
  "recently-modified": Clock,
  stale: Flame,
  heavy: HardDrive,
  "cleanup-candidates": Trash2,
  archived: Archive,
  "no-remote": Link2Off,
  dirty: GitBranch,
  missing: AlertTriangle,
};
```

(Add this import block alongside the existing `import type { ScanFolderT } from "@lunor/shared";` line at the top of the file, and add `import { FolderMultiSelect } from "./FolderMultiSelect.js";` from Task 5 if not already present.)

- [ ] **Step 2: Add search icon and clear button to the search input**

Replace:

```tsx
        <input
          id="repo-search"
          value={search.q}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search repos, notes, paths"
          className="w-full rounded-xl px-4 py-3 text-sm hover:border-[var(--accent)]"
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
          }}
        />
```

with:

```tsx
        <div className="relative w-full">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--text-3)" }}
          />
          <input
            id="repo-search"
            value={search.q}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search repos, notes, paths"
            className="w-full rounded-xl py-3 pl-10 pr-9 text-sm hover:border-[var(--accent)]"
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
            }}
          />
          {search.q ? (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 hover:bg-[var(--surface-3)]"
              onClick={() => onSearchChange("")}
            >
              <X size={14} style={{ color: "var(--text-2)" }} />
            </button>
          ) : null}
        </div>
```

- [ ] **Step 3: Split the filter chip row into primary chips + overflow dropdown**

Replace the final `<div className="flex flex-wrap gap-2">...</div>` block with:

```tsx
      <div className="flex flex-wrap items-center gap-2">
        {PRIMARY_FILTERS.map((filter) => {
          const Icon = ICONS[filter];
          const active = filter === search.filter;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={active}
              onClick={() => onFilterChange(filter)}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)]"
              style={{
                border: active
                  ? "1px solid var(--accent)"
                  : "1px solid var(--border)",
                background: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--text-1)" : "var(--text-2)",
              }}
            >
              <Icon size={13} />
              {LABELS[filter]}
            </button>
          );
        })}
        <FilterOverflow
          filters={FILTERS.filter(
            (filter) => !PRIMARY_FILTERS.includes(filter as never),
          )}
          active={search.filter}
          onChange={onFilterChange}
        />
      </div>
```

- [ ] **Step 4: Add the `FilterOverflow` sub-component in the same file**

Add above the `export function FilterBar` line:

```tsx
function FilterOverflow({
  filters,
  active,
  onChange,
}: {
  filters: readonly string[];
  active: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeIsOverflow = filters.includes(active);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)]"
        style={{
          border: activeIsOverflow
            ? "1px solid var(--accent)"
            : "1px solid var(--border)",
          background: activeIsOverflow ? "var(--accent-soft)" : "transparent",
          color: activeIsOverflow ? "var(--text-1)" : "var(--text-2)",
        }}
        onClick={() => setOpen((v) => !v)}
      >
        {activeIsOverflow ? LABELS[active as keyof typeof LABELS] : "More filters"}
        <ChevronDown size={13} />
      </button>
      {open ? (
        <div
          className="absolute left-0 top-full z-50 mt-2 w-56 rounded-xl p-1"
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
          }}
        >
          {filters.map((filter) => {
            const Icon = ICONS[filter as keyof typeof ICONS];
            return (
              <button
                key={filter}
                type="button"
                className="flex w-full items-center gap-2 rounded-lg p-2 text-left text-xs hover:bg-[var(--surface-3)]"
                style={{
                  color:
                    filter === active ? "var(--accent)" : "var(--text-1)",
                }}
                onClick={() => {
                  onChange(filter);
                  setOpen(false);
                }}
              >
                <Icon size={13} />
                {LABELS[filter as keyof typeof LABELS]}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
```

Add `ChevronDown` to the `lucide-react` import list from Step 1, and add `import { useEffect, useRef, useState } from "react";` at the top of the file.

- [ ] **Step 5: Typecheck and build**

Run: `pnpm --filter @lunor/web typecheck && pnpm --filter @lunor/web build`
Expected: both succeed. Fix any TS errors from the `ICONS`/`LABELS` index typing (both are `Record`s keyed by the exact filter/sort union types, so `as keyof typeof ICONS` casts on the loosely-typed `filters: readonly string[]` prop are expected and correct here).

- [ ] **Step 6: Lint and auto-fix formatting**

Run: `pnpm lint`
If Biome reports only formatting diffs, run: `npx biome check --write packages/web/src/components/FilterBar.tsx` then `pnpm lint` again to confirm clean.

- [ ] **Step 7: Commit**

```bash
git add packages/web/src/components/FilterBar.tsx
git commit -m "feat(web): filter bar icons, top-3 + overflow, search input polish"
```

---

### Task 7: RepoCard fit-and-finish

**Files:**
- Modify: `packages/web/src/components/RepoCard.tsx`

**Interfaces:**
- No prop changes - `RepoCard({ repo, from })` signature stays the same.

- [ ] **Step 1: Add icons to the action buttons**

In `packages/web/src/components/RepoCard.tsx`, add the import:

```ts
import { Code2, FolderOpen, Star, Terminal } from "lucide-react";
```

Replace the three action buttons' content (currently bare `Code`, `Term`, `Files` text) so each button becomes:

```tsx
        <button
          type="button"
          className="rounded-lg border border-[var(--border)] px-2 py-1 text-xs hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
          onClick={(event) => {
            event.stopPropagation();
            triggerAction(repo.id, "open-vscode").catch((error: Error) =>
              toast(error.message),
            );
          }}
        >
          <span className="flex items-center gap-1">
            <Code2 size={13} />
            Code
          </span>
        </button>
```

Apply the same `<span className="flex items-center gap-1"><Icon size={13} />Label</span>` wrapping to the Terminal (`Term`) and Files buttons, using `Terminal` and `FolderOpen` respectively, and replacing the literal `rgba(124, 140, 248, 0.1)` hover background already in the file with `var(--accent-soft)`.

Also replace the pin star/outline characters with the `Star` icon (filled when pinned): change

```tsx
        <button
          type="button"
          aria-label={repo.isPinned ? "Unpin" : "Pin"}
          style={{ color: repo.isPinned ? "var(--accent)" : "var(--text-2)" }}
          onClick={(event) => {
            event.stopPropagation();
            pin.mutate();
          }}
        >
          {repo.isPinned ? "★" : "☆"}
        </button>
```

to:

```tsx
        <button
          type="button"
          aria-label={repo.isPinned ? "Unpin" : "Pin"}
          style={{ color: repo.isPinned ? "var(--accent)" : "var(--text-2)" }}
          onClick={(event) => {
            event.stopPropagation();
            pin.mutate();
          }}
        >
          <Star size={15} fill={repo.isPinned ? "var(--accent)" : "none"} />
        </button>
```

- [ ] **Step 2: Remove dead vertical space**

The card currently has no fixed height (it already uses `p-4` with content-driven height, per the earlier polish pass), but the four metadata `<div>` rows each carry their own `mt-*` margin, which is fine. Confirm there is no `min-h-*` class on the root card `<div>` - there isn't (checked: `className="group w-72 shrink-0 rounded-xl border border-[var(--border)] p-4 text-left hover:border-[var(--accent)]"`). No structural change is needed here beyond what Step 1 already does; this step is a verification read, not a code change. (The "blank space" reported in the original feedback was the grid-view sizing issue already fixed by the `auto-fill`/`max-content` grid template in the previous polish pass - Task 8 double-checks the list view's analogous issue.)

- [ ] **Step 3: Typecheck and build**

Run: `pnpm --filter @lunor/web typecheck && pnpm --filter @lunor/web build`
Expected: both succeed.

- [ ] **Step 4: Commit**

```bash
git add packages/web/src/components/RepoCard.tsx
git commit -m "feat(web): repo card icons and accent-soft token cleanup"
```

---

### Task 8: RepoList fit-and-finish (icons, container height, default view)

**Files:**
- Modify: `packages/web/src/components/RepoList.tsx`
- Modify: `packages/web/src/screens/Dashboard.tsx` (default view state)

**Interfaces:**
- No prop changes on `RepoList`.

- [ ] **Step 1: Add icons to the list row action buttons**

In `packages/web/src/components/RepoList.tsx`, add the import:

```ts
import { Code2, Star, Terminal, Trash2 } from "lucide-react";
```

Replace the pin button:

```tsx
              <button
                type="button"
                className="w-8 text-center"
                style={{
                  color: repo.isPinned ? "var(--accent)" : "var(--text-2)",
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  pin.mutate({ repoId: repo.id, isPinned: !repo.isPinned });
                }}
              >
                {repo.isPinned ? "★" : "☆"}
              </button>
```

with:

```tsx
              <button
                type="button"
                className="flex w-8 items-center justify-center"
                style={{
                  color: repo.isPinned ? "var(--accent)" : "var(--text-2)",
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  pin.mutate({ repoId: repo.id, isPinned: !repo.isPinned });
                }}
              >
                <Star size={14} fill={repo.isPinned ? "var(--accent)" : "none"} />
              </button>
```

Replace the `Code`/`Term`/`Remove` buttons' text content the same way as Task 7 - each gets `<span className="flex items-center gap-1"><Icon size={12} />Label</span>`, using `Code2` for "Code", `Terminal` for "Term", and `Trash2` for "Remove". Replace the `rgba(124, 140, 248, 0.08)` selected-row background literal with `var(--accent-soft)`.

- [ ] **Step 2: Make the list container height content-driven**

Replace:

```tsx
    <div
      ref={parentRef}
      className="overflow-auto rounded-2xl"
      style={{
        height: "min(70vh, 640px)",
        background: "var(--surface-1)",
        border: "1px solid var(--border)",
      }}
    >
```

with:

```tsx
    <div
      ref={parentRef}
      className="overflow-auto rounded-2xl"
      style={{
        height: `min(70vh, ${Math.max(repos.length * 36, 36)}px)`,
        background: "var(--surface-1)",
        border: "1px solid var(--border)",
      }}
    >
```

(`36` matches the existing `estimateSize: () => 36` row height already used by `rowVirtualizer` above in the same file - this makes the scroll container exactly as tall as its rows, up to the existing `70vh` cap, instead of always reserving a fixed 640px regardless of row count.)

- [ ] **Step 3: Flip the default view to grid in `Dashboard.tsx`**

In `packages/web/src/screens/Dashboard.tsx`, change:

```ts
  const [view, setView] = useState<"list" | "grid">(
    localStorage.getItem("lunor-view") === "grid" ? "grid" : "list",
  );
```

to:

```ts
  const [view, setView] = useState<"list" | "grid">(
    localStorage.getItem("lunor-view") === "list" ? "list" : "grid",
  );
```

(This flips the fallback: previously anything other than the literal string `"grid"` defaulted to list; now anything other than the literal string `"list"` defaults to grid, so a first-time visitor with no `localStorage` value sees grid.)

- [ ] **Step 4: Typecheck and build**

Run: `pnpm --filter @lunor/web typecheck && pnpm --filter @lunor/web build`
Expected: both succeed.

- [ ] **Step 5: Lint and auto-fix formatting**

Run: `pnpm lint`; if only formatting diffs are reported, run `npx biome check --write packages/web/src/components/RepoList.tsx packages/web/src/screens/Dashboard.tsx` then re-run `pnpm lint`.

- [ ] **Step 6: Commit**

```bash
git add packages/web/src/components/RepoList.tsx packages/web/src/screens/Dashboard.tsx
git commit -m "feat(web): list view icons, content-sized container, default to grid view"
```

---

### Task 9: Final verification pass

**Files:** none (verification only).

- [ ] **Step 1: Full typecheck**

Run: `pnpm typecheck`
Expected: `packages/shared`, `packages/server`, `packages/web` all report `Done` with no errors.

- [ ] **Step 2: Full lint**

Run: `pnpm lint`
Expected: `Checked N files` with no errors.

- [ ] **Step 3: Full server test suite**

Run: `pnpm --filter @lunor/server test`
Expected: all test files pass, including the new `repo-query.test.ts` case from Task 1 (total test count is 51 - the 50 from before this plan plus the new multi-folder test).

- [ ] **Step 4: Full web build**

Run: `pnpm --filter @lunor/web build`
Expected: succeeds, output includes the vendored Inter `.woff2` files under `dist/assets/`.

- [ ] **Step 5: Manual smoke check via curl (no Playwright)**

```bash
pnpm --filter @lunor/server exec tsx src/cli.ts --port 3402 --db /tmp/lunor-final-check.db --no-open &
sleep 1
curl -s http://localhost:3402/ | grep -o '<title>[^<]*</title>'
curl -s -X POST http://localhost:3402/api/scan-folders -H 'content-type: application/json' -d '{"path":"/tmp"}'
curl -s http://localhost:3402/api/repos
kill %1
```
Expected: title tag present, folder POST returns 201, repos GET returns `[]` (no `.git` dirs directly under `/tmp` in a clean check, which is fine - this step confirms the server boots and serves the rebuilt assets, not repo content).

- [ ] **Step 6: Report to user**

Summarize what changed (font, colors, icons, static nav, folder management, multi-folder filter, top-3+overflow filters, grid default) and note that a live browser check is available on request (Playwright MCP), per the standing instruction not to launch it proactively.

---

## Self-review notes

- Every task ends in `pnpm --filter @lunor/web typecheck` (or the server equivalent) plus a commit - matches the Global Constraints.
- Task 1 is the only task with a real automated test (server-side, testable in isolation); all `packages/web` changes are visual/structural with no test runner configured in this repo (confirmed via `package.json`'s `test` script), so their "test" step is typecheck + build + a curl-based manual check, consistent with how the rest of this session's work was verified.
- Checked for placeholders: none found - every step has literal file paths and complete code.
- Checked type consistency: `FolderMultiSelect`'s `value`/`onChange` signature matches `FilterBar`'s existing `onFolderChange: (value: string) => void` prop exactly; `AppHeader`'s `action?: ReactNode` matches what `Dashboard.tsx` passes (a `<button>` element) and what `Cleanup.tsx` passes (nothing, i.e. `undefined`).
