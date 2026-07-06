# Lunor Deferred Scope

Status: living document.
Date: 2026-07-06.
Purpose: every feature and requirement deliberately excluded from the MVP is documented here in detail, so nothing is lost and each item can be promoted into a future PRD revision with acceptance criteria already drafted.
Source: `lunor_prd.md` revision 1.1 and Decisions Log D1-D10.

Priority key: P1 = next release (v1.1), P2 = V2, P3 = V3, NG = explicit non-goal (no current plan).

---

## 1. v1.1 Scope (P1)

### 1.1 Repo Delete (deferred by D4)

What: delete an entire repository from disk, safely.

Requirements:

- Default action moves the repo to the OS trash (`trash` npm package; Recycle Bin on Windows, `gio trash` on Linux).
- Permanent delete hidden behind an advanced flow.
- Before any delete, run the high-risk checks from PRD Section 20: uncommitted changes, no remote, unpushed commits, recently modified.
- Each triggered risk renders an explicit warning in the confirmation dialog.
- Permanent deletion requires typing the exact repo name.
- Deletion goes through the Safety Guard (spec Section 5.5) and records a `repo_deleted` event with the risk flags that were shown.

Acceptance criteria:

- A dirty repo cannot be deleted without the dirty warning being displayed and acknowledged.
- Trash-based delete is recoverable from the OS trash.
- WSL limitation is handled: if no trash implementation is available, the UI offers only archive or permanent delete with typed confirmation, never a silent permanent fallback.

Dependency: safety regression suite from MVP must be green first; that was the reason for deferral.

### 1.2 macOS Support (deferred by D2)

What: full platform support for macOS.

Requirements:

- Platform adapter entries: file manager `open -R`, default terminal template for Terminal.app and iTerm2, editor unchanged.
- Trash via the same `trash` package (native support is best on macOS).
- DB path `~/Library/Application Support/lunor/lunor.db`.
- CI job on a macOS runner.

Acceptance criteria: all MVP acceptance criteria (PRD Section 26) pass on macOS.

---

## 2. V2 Scope (P2)

### 2.1 AI-Generated Repo Summaries (D7)

What: generate a short natural-language summary of what each repo is, stored in the reserved `repos.summary` column.

Requirements:

- Input: README, package manifests, directory structure, recent commit messages; never full source upload without explicit consent.
- Provider abstraction: local model or external API; the choice is Open Question 4 (Section 5) and must be resolved before build.
- Summaries are user-editable and clearly labeled as generated.
- Batch generation with progress UI and a per-repo regenerate action.

Acceptance criteria: summary appears on hover detail; search includes summary text; no network call happens unless the user has configured a provider.

### 2.2 Deep Stack Detection

What: replace MVP marker-file badges (D5) with real stack analysis.

Requirements: parse manifests (dependencies in `package.json`, `pyproject.toml`, `Cargo.toml`, etc.) to identify frameworks (Next.js, FastAPI, Rails), not just languages; badge taxonomy with icons; detection results cached per manifest mtime.

### 2.3 Tags

What: user-defined labels on repos (e.g. `work`, `learning`, `client-x`).

Requirements: many-to-many `tags` / `repo_tags` tables; tag filter chips; tag management in settings; tags searchable.

### 2.4 Bulk Cleanup

What: select many repos and delete dependencies across all of them in one flow.

Requirements: multi-select on the cleanup dashboard; a single confirmation listing every folder and the grand total; sequential execution with per-repo progress and a partial-failure report.
The MVP endpoint `POST /api/cleanup/delete-deps` already reserves the shape.

### 2.5 Repo Health Score

What: a composite score per repo (activity, git hygiene, dependency weight) to rank attention candidates.
Requirements: transparent formula documented in-app; sortable column; feeds cleanup recommendations.

### 2.6 Duplicate Repo Detection

What: detect the same project cloned in multiple places.
Requirements: match on remote URL first, then on name + content heuristics; UI groups duplicates and shows which copy is freshest.

### 2.7 Better Git Status

What: expand `clean/dirty/unknown` to untracked files, uncommitted changes, unpushed commits, and behind-remote.

Requirements:

- `git status --porcelain=v2 --branch` parsing for ahead/behind.
- Never runs `git fetch` automatically (network); ahead/behind reflects the last local fetch, and the UI labels it accordingly.
- Powers the repo-delete risk checks (1.1), so parts of this may be pulled forward into v1.1.

### 2.8 "How to Run This Project" Detection

What: detect run commands from `package.json` scripts, `Makefile`, `docker-compose.yml`, `README` blocks; display on the detail view.
Explicitly display-only: Lunor does not execute these commands (see NG-9 in Section 4).

### 2.9 Custom Actions Per Stack

What: user-defined action buttons scoped by detected stack (e.g. "Open in browser at :3000" for Next.js repos).
Requirements: same template mechanism as the launcher (argument arrays, `{path}` substitution, no shell); templates validated at save time.

### 2.10 Command Palette

What: keyboard-driven palette (Ctrl+K) to jump to any repo and trigger any action.
Requirements: fuzzy search over repo names; action list scoped to the focused repo; fully keyboard navigable.

### 2.11 Open in Cursor / Windsurf / Zed / Neovim / Codex / Claude

What: additional launcher targets beyond VS Code.
Requirements: each is a launcher template preset; detection of installed tools populates suggested presets; per-user default editor setting.

### 2.12 Export Repo Inventory

What: export the repo list as Markdown, CSV, or JSON.
Requirements: respects current filters; includes metadata columns; written via a download response, no filesystem write outside the browser download.

### 2.13 Scheduled Background Scan (D9)

What: periodic automatic rescans while the server runs.
Requirements: interval setting (default off); scans use the same job queue and cancellation; a "last scanned" indicator per folder; never runs at startup unless enabled.

### 2.14 Optional Nested Repo Scanning (D8)

What: detect repos inside repos (e.g. vendored checkouts, monorepo submodules).
Requirements: off by default; per-selected-folder toggle; nested repos rendered with a parent-child indicator; safety guard treats nested repo paths independently.

### 2.15 Optional Non-Git Project Detection (Open Question 3)

What: detect projects without `.git` by marker files alone.
Requirements: off by default; detected entries clearly badged "no git"; git-dependent features (status, branch, delete risk checks) degrade gracefully.

---

## 3. V3 Scope (P3)

Each item below assumes V2 summaries and stack detection exist.

### 3.1 AI Repo Memory

Persistent, queryable memory of what each repo is, why it exists, and its history of Lunor events, built from notes, summaries, and events.

### 3.2 Ask Questions About a Repo

Chat interface scoped to one repo; retrieval over its summary, README, manifests, and structure; answers cite files.

### 3.3 Generated Documents

Generate README, architecture summary, cleanup plan, and onboarding guide per repo.
All outputs are written only with explicit user confirmation, and never silently into the repo (extends the notes rule from PRD FR10).

### 3.4 Agent Integration (Codex / Claude)

Launch an agent session preloaded with repo context.
Contract with Open Question 6; requires a security review because it crosses the "no arbitrary execution" boundary.

### 3.5 Local Embeddings and Cross-Repo Search

Embed summaries and notes locally; semantic search across all repos ("which repo had the pgvector retriever?").
Local-only by default, consistent with the privacy posture.

### 3.6 Local Knowledge-Base Integration

Feed repo inventory and summaries into an external local knowledge base; export/import contract to be defined.

---

## 4. Explicit Non-Goals (NG)

Documented so future contributors know these were considered and rejected for MVP, not forgotten (PRD Section 6).

- NG-1 Cloud sync.
- NG-2 Multi-user accounts.
- NG-3 GitHub OAuth.
- NG-4 Full GitHub/GitLab/Bitbucket project management.
- NG-5 CI/CD deployment features.
- NG-6 Remote server deployment.
- NG-7 Complex permission systems.
- NG-8 Automatic AI summaries in v1 (now scheduled as 2.1).
- NG-9 Arbitrary shell command execution from the browser.
  This is a permanent security boundary, not a deferral.
- NG-10 Full IDE replacement.
- NG-11 Whole-filesystem or home-directory scanning by default.
  Permanent product principle, not a deferral.
- NG-12 Managing repos outside user-selected folders.

## 5. Open Questions Still Unresolved

Carried from PRD Section 27; each blocks the listed deferred item.

1. Browser-only vs desktop app packaging (Tauri/Electron) later. Blocks nothing yet; revisit after v1.1 adoption feedback.
2. Notes optionally mirrored to a `.lunor.md` file inside the repo. Blocks nothing; would extend FR10.
3. Non-Git project detection default behavior. Blocks 2.15.
4. AI summaries local-only vs external APIs. Blocks 2.1, 3.x.
5. Multiple workspaces/profiles. Would affect DB layout; decide before V2 schema work.
6. Codex/Claude/Cursor integration depth. Blocks 2.11 presets and 3.4.
7. LAN access with auth vs localhost-only forever. Security-relevant; default remains localhost-only until decided.
8. Folder categories ("work", "personal", "learning", "archive"). Overlaps with tags (2.3); likely resolved by shipping tags instead.

## 6. Promotion Process

To promote an item out of this document:

1. Resolve its listed open questions.
2. Write acceptance criteria into the PRD (new FR or extend an existing one).
3. Add a Decisions Log entry.
4. Extend the technical spec with the design.
5. Remove the item from this document in the same change.
