# Lunor Phase 5: Git, Settings, Polish, Packaging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Git metadata (branch, remote, clean/dirty) collected during scans; archive gains the move-to-folder option with dirty warnings; a real settings page; visual and accessibility polish (Geist, focus, reduced motion); Windows-native verification; publishable `lunor` npm package. MVP complete per PRD Section 26.

**Architecture:** `git.ts` inspector (execa `git` argv-only, 5 s timeout, absent-binary tolerant) invoked per-repo inside the scan sizing pass; settings page consumes existing settings routes plus new keys; packaging via tsup bundling server + prebuilt web dist into one npm package.

**Tech Stack:** no new runtime dependencies. Geist font files vendored into `packages/web/public/fonts/` (woff2, self-hosted - no runtime network fetch, consistent with the privacy posture).

## Global Constraints

Phase 1-4 headers apply. Additions:

- `git` invocations: argument arrays only, `cwd` = repo path, `timeout: 5000`, failures map to `unknown` - never crash a scan.
- No automatic `git fetch` ever (network); ahead/behind is out of MVP scope (deferred doc 2.7).
- Settings page copy uses "Scan Folder" vocabulary and shows command templates with `{path}` placeholder documentation inline.

## Existing interfaces consumed

- `ScanQueue.run()` sizing pass loop (Phase 3) - git inspection slots into the same per-repo iteration.
- `getSettings`/`settingsRoutes` (Phase 2); `Settings` zod schema (extended here).
- `assertRepoActionable` guard; `SidePanel` archive toggle (Phase 4).

---

### Task 1: Git inspector

**Files:**
- Create: `packages/server/src/services/git.ts`
- Test: `packages/server/test/git.test.ts`

**Interfaces:**
- Produces: `inspectRepo(path: string): Promise<{ currentBranch: string | null; remoteUrl: string | null; gitStatus: "clean" | "dirty" | "unknown" }>`; `gitAvailable(): Promise<boolean>` (memoized).

- [ ] **Step 1: Failing test** (uses real `git` - available in dev and CI)

`packages/server/test/git.test.ts`:
```ts
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execaSync } from "execa";
import { describe, expect, it } from "vitest";
import { inspectRepo } from "../src/services/git.js";

function gitRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), "lunor-git-"));
  const g = (...args: string[]) => execaSync("git", args, { cwd: dir });
  g("init", "-b", "main");
  g("config", "user.email", "t@t"); g("config", "user.name", "t");
  writeFileSync(join(dir, "a.txt"), "x");
  g("add", "."); g("commit", "-m", "init");
  return dir;
}

describe("inspectRepo", () => {
  it("clean repo: branch main, no remote, clean", async () => {
    const r = await inspectRepo(gitRepo());
    expect(r).toEqual({ currentBranch: "main", remoteUrl: null, gitStatus: "clean" });
  });
  it("dirty after modification", async () => {
    const dir = gitRepo();
    writeFileSync(join(dir, "a.txt"), "changed");
    expect((await inspectRepo(dir)).gitStatus).toBe("dirty");
  });
  it("remote url read when set", async () => {
    const dir = gitRepo();
    execaSync("git", ["remote", "add", "origin", "https://github.com/x/y.git"], { cwd: dir });
    expect((await inspectRepo(dir)).remoteUrl).toBe("https://github.com/x/y.git");
  });
  it("non-git dir yields unknowns", async () => {
    const r = await inspectRepo(mkdtempSync(join(tmpdir(), "lunor-plain-")));
    expect(r.gitStatus).toBe("unknown");
  });
});
```

- [ ] **Step 2: Run, verify fail.**

- [ ] **Step 3: Implement**

`packages/server/src/services/git.ts`:
```ts
import { execa } from "execa";

let available: boolean | null = null;
export async function gitAvailable(): Promise<boolean> {
  if (available === null) {
    try {
      await execa("git", ["--version"], { timeout: 5000 });
      available = true;
    } catch {
      available = false;
    }
  }
  return available;
}

async function git(cwd: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await execa("git", args, { cwd, timeout: 5000 });
    return stdout.trim();
  } catch {
    return null;
  }
}

export async function inspectRepo(path: string) {
  if (!(await gitAvailable()))
    return { currentBranch: null, remoteUrl: null, gitStatus: "unknown" as const };
  const [branch, remote, porcelain] = await Promise.all([
    git(path, ["rev-parse", "--abbrev-ref", "HEAD"]),
    git(path, ["remote", "get-url", "origin"]),
    git(path, ["status", "--porcelain"]),
  ]);
  return {
    currentBranch: branch,
    remoteUrl: remote,
    gitStatus: porcelain === null ? ("unknown" as const) : porcelain === "" ? ("clean" as const) : ("dirty" as const),
  };
}
```

- [ ] **Step 4: Wire into scan** - in the Phase 3 sizing loop in `scan-queue.ts`, alongside sizes:

```ts
const gitInfo = await inspectRepo(repo.path);
// merge into the existing update:
.set({ sizeBytes: total, depsSizeBytes: depsTotal, ...gitInfo, updatedAt: now() })
```
Respect a new settings toggle (Task 2): skip `inspectRepo` when `gitChecks` is false (fields stay as-is).

- [ ] **Step 5: Run all server tests, verify pass** (scan tests now assert `gitStatus` transitions from `unknown`; update the Phase 1 assertions accordingly - they currently expect `unknown` which remains true for fixture dirs with a bare `.git` directory, since `git status` fails there → `unknown`. Verify no regressions.)

- [ ] **Step 6: Commit** - `git commit -am "feat(server): git inspector wired into scans"`

---

### Task 2: Settings expansion and settings page

**Files:**
- Modify: `packages/shared/src/index.ts` (`Settings` gains `archiveFolder: z.string().nullable()`, `gitChecks: z.boolean()`, `usageTracking: z.boolean()`, `depFolderPatterns: z.array(z.string())` - defaults `null`, `true`, `true`, `[...DEP_TYPES]`), `packages/server/src/routes/settings.ts` (defaults), `packages/server/src/routes/actions.ts` (skip `trackOpen` when `usageTracking` false), `packages/server/src/services/disk.ts` (`detectDepFolders(repoPath, patterns?)` accepts the configured list)
- Create: `packages/web/src/screens/Settings.tsx` + route `/settings`
- Test: extend `packages/server/test/settings.test.ts` for new defaults

**Interfaces:**
- Produces: `/settings` page with sections: Scan Folders (embeds `FolderManager` inline, not a modal), Commands (editor/terminal/file-manager template inputs with `{path}` hint and a "Test" button per template that launches against the first repo), Scanning (depth slider 1-12, ignored folders tag input, dependency patterns tag input), Privacy (git checks toggle, usage tracking toggle), Archive (archive folder path via `FolderPicker`).
- All fields save via `PATCH /api/settings` on change with an "Saved" toast (ok kind).

- [ ] **Step 1: Failing test for new defaults** (gitChecks true, depFolderPatterns contains node_modules). **Step 2: verify fail. Step 3: implement schema + defaults + wiring. Step 4: build the page. Step 5: verify pass + manual: change terminal template to ghostty, Test button opens it; disable git checks, rescan → fields keep old values.**

- [ ] **Step 6: Commit** - `git commit -am "feat: settings page (commands, scanning, privacy, archive)"`

---

### Task 3: Archive move option with dirty warning

**Files:**
- Modify: `packages/server/src/routes/repos.ts` (new route), `packages/shared/src/index.ts`, `packages/web/src/components/SidePanel.tsx`
- Test: `packages/server/test/archive.test.ts`

**Interfaces:**
- Produces (shared): `ArchiveBody = z.object({ move: z.boolean() })`.
- Produces (server): `POST /api/repos/:id/archive` - always sets `isArchived = 1`; when `move: true`: requires `archiveFolder` setting (409 NO_ARCHIVE_FOLDER otherwise), refuses when destination exists (409 DEST_EXISTS), moves the directory via `fs.rename` with `fs.cp`+`fs.rm` fallback for cross-device, updates `repos.path`, records `repo_archived` event with `{ moved: true, from, to }`. Response includes `warnings: string[]` - `["Repository has uncommitted changes"]` when `gitStatus === "dirty"` (client shows the warning BEFORE calling, via the repo's known status; server echoes it for the event record).
- Web: SidePanel archive flow becomes a dialog: radio "Mark as archived" (default) / "Move to archive folder" (disabled with hint when no archive folder configured); dirty repos show a warning banner in the dialog.

- [ ] **Step 1: Failing tests** - mark-only archives without move; move relocates dir and updates path; move without configured folder → 409; dirty repo response carries the warning (make fixture dirty by writing an untracked file, requires Task 1's inspector ran during scan - use a real git fixture as in `git.test.ts`).
- [ ] **Step 2-4: fail → implement → pass.**
- [ ] **Step 5: Commit** - `git commit -am "feat: archive with optional move and dirty warnings (FR8)"`

---

### Task 4: Visual and accessibility polish

**Files:**
- Modify: `packages/web/src/index.css`, `packages/web/index.html`, components as listed
- Create: `packages/web/public/fonts/` (Geist + Geist Mono woff2, vendored from the geist-font release; MIT-licensed)

- [ ] **Step 1: Geist self-hosted** - `@font-face` for Geist (400/500/600) and Geist Mono (400) in `index.css` with `font-display: swap`; `font-family` stacks updated; `font-variant-numeric: tabular-nums` on all `font-mono` metadata (add a `.num` utility).
- [ ] **Step 2: Motion discipline** - panel slide + dialog fade already exist; add global `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }`; size shimmer honors it.
- [ ] **Step 3: Focus + a11y sweep** - visible 2 px accent `:focus-visible` outline everywhere (audit every interactive element); dialogs get `role="dialog"` `aria-modal` + focus trap (small `useFocusTrap` hook: on mount focus first focusable, Tab cycles, Esc closes, restore focus on unmount) applied to FolderPicker, FolderManager, DeleteDepsDialog, archive dialog; filter chips `aria-pressed`; scan strip `role="status"` (exists) + `aria-live="polite"`; color-only signals get text (status dot pairs with `title`/visible text everywhere).
- [ ] **Step 4: Empty/loading states audit** - walk design.md Section 2 list; fix any missing state (dashboard zero-match search shows "Nothing matches" + Clear filters button; cleanup loading shows three shimmer rows).
- [ ] **Step 5: Verify** - keyboard-only full journey; Lighthouse a11y pass ≥ 95 on dashboard; reduced-motion OS setting kills all animation.
- [ ] **Step 6: Commit** - `git commit -am "polish: geist fonts, focus traps, reduced motion, state audit"`

---

### Task 5: Windows-native pass

**Files:**
- Modify: as found; expected hot spots listed

- [ ] **Step 1: Audit path handling** - `fs-browse` roots (drive letters from Task 1 Phase 2 `browseRoots("win32", …)`), `guard.ts` prefix checks (use `path.sep` - already does), `cli.ts` APPDATA db path (exists), scanner separators (uses `join` - fine).
- [ ] **Step 2: Run the full server suite on Windows** (real machine or CI `windows-latest` job). Add `.github/workflows/ci.yml` if absent: matrix `[ubuntu-latest, windows-latest]`, steps: pnpm install, typecheck, lint, web build, server test.
- [ ] **Step 3: Manual on Windows/WSL** - `wt -d` terminal template works; `explorer.exe` opens repo dir; picker lists drives; WSL: `/mnt/c` browsable, Windows VS Code opens WSL path via `code` shim.
- [ ] **Step 4: Fix what breaks; each fix gets a regression test where testable.**
- [ ] **Step 5: Commit** - `git commit -am "fix: windows-native path, terminal, and picker verification + CI matrix"`

---

### Task 6: Packaging and release readiness

**Files:**
- Modify: `packages/server/package.json`, root `package.json`
- Create: `packages/server/tsup.config.ts`, `README.md`

- [ ] **Step 1: Build pipeline** - `tsup.config.ts`: entry `src/cli.ts`, format esm, `banner: { js: "#!/usr/bin/env node" }`, external `better-sqlite3` (native). Server `package.json`: `"name": "lunor"` (the publishable package), `files: ["dist", "web-dist"]`, `scripts.build`: `tsup && cp -r ../web/dist web-dist` (Windows-safe: use a small `build.mjs` with `fs.cpSync` instead of `cp -r`). `cli.ts` static-root lookup gains the packaged location (`web-dist` next to `dist/cli.js`) before the monorepo dev path.
- [ ] **Step 2: Verify pack** - `pnpm --filter @lunor/server exec npm pack --dry-run` lists dist + web-dist and nothing stray; `node packages/server/dist/cli.js --no-open --db /tmp/pack-check.db` serves UI + API.
- [ ] **Step 3: README** - quickstart (`npm i -g lunor`, `lunor`), flags table, screenshot placeholder path `docs/assets/dashboard.png` (take a real screenshot and commit it), privacy note (localhost-only, no telemetry), link to docs/.
- [ ] **Step 4: Commit** - `git commit -am "build: publishable lunor package (tsup bundle + web assets)"`

---

### Task 7: MVP gate - PRD Section 26 walkthrough

- [ ] **Step 1: Full suite** - `pnpm --filter @lunor/web build && pnpm --filter @lunor/server test && pnpm typecheck && pnpm lint` green on Linux and Windows CI.
- [ ] **Step 2: Manual checklist** - walk all 18 PRD Section 26 criteria against a real machine with 3 scan folders and 50+ repos; record pass/fail per criterion in `docs/mvp-acceptance-2026-07.md` (criterion, evidence, pass/fail).
- [ ] **Step 3: UX debt closeout** - every Phase-owned item in `docs/lunor-ux-debt.md` marked shipped or explicitly re-owned to v1.1 with reason.
- [ ] **Step 4: Commit** - `git commit -am "docs: mvp acceptance walkthrough"`. Tag: `git tag v0.1.0`.

## Phase 5 exit criteria

All PRD Section 26 criteria pass (criterion 17 destructive-confirmation verified across delete-deps, archive-move, folder-remove flows). Deferred-scope doc remains the single home for v1.1+ work (repo delete, macOS, scheduled scans, and the rest).
