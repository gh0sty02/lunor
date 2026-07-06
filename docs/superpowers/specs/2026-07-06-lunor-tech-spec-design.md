# Lunor Technical Specification (MVP)

Status: draft for review.
Date: 2026-07-06.
Source: `lunor_prd.md` revision 1.1 (see Decisions Log D1-D10).
Scope: planning only.
No code exists yet.

---

## 1. Overview

Lunor is a local-first web dashboard for discovering, opening, cleaning, and managing local code repositories.
The user runs `lunor` in a terminal, and a single Node.js process starts, serving both the HTTP API and the prebuilt web UI at `http://localhost:3333`.
All data lives in a local SQLite database.
No network access beyond localhost is required or performed.

## 2. Decided Technology Stack

### Runtime and language

- Node.js 22 LTS.
- TypeScript 5.x in strict mode across backend, frontend, and shared packages.

### Backend

- Fastify 5 as the HTTP server.
- `better-sqlite3` for synchronous, fast, zero-config SQLite access.
- Drizzle ORM for schema definition, type-safe queries, and migrations (`drizzle-kit`).
- `zod` for request validation at every API boundary (wired via `fastify-type-provider-zod`).
- `execa` for launching external processes (editors, terminals, file managers, git) with argument arrays, never shell strings.
- `open` for opening URLs and file-manager windows cross-platform.
- `trash` reserved for v1.1 repo deletion.

### Frontend

- Vite 6 + React 19 single-page application.
- Tailwind CSS 4 + shadcn/ui for components.
- TanStack Query for server state, polling scan progress.
- TanStack Router (file-based, typed) for the small route set: dashboard, cleanup, settings, onboarding.
- The production build is emitted to a `dist/` folder that Fastify serves via `@fastify/static`.

### Developer toolchain (CLI tools)

- `pnpm` workspaces for the monorepo.
- `tsx` for running TypeScript directly in development.
- `tsup` for bundling the server and CLI entry into a publishable package.
- Biome for linting and formatting (single tool, replaces ESLint + Prettier).
- Vitest for unit and integration tests.
- Playwright for end-to-end tests against the real server.
- `drizzle-kit` for generating and applying SQLite migrations.
- `concurrently` for the dev script running Vite and the API server together.

### Packaging

- One npm package publishing a `lunor` bin.
- `lunor` starts the server, prints the URL, and opens the browser (flag `--no-open` to suppress).
- Flags: `--port <n>` (default 3333), `--host` (default 127.0.0.1, not configurable to non-loopback in MVP), `--db <path>`.

## 3. Repository Layout

```txt
lunor/
  package.json            # workspace root
  packages/
    server/               # Fastify app, services, CLI entry
      src/
        cli.ts            # bin entry: arg parsing, boot, open browser
        app.ts            # Fastify instance, route registration
        db/               # drizzle schema, migrations, connection
        routes/           # one file per resource (folders, repos, actions, cleanup, settings)
        services/
          scanner.ts      # folder walk + repo discovery
          git.ts          # git inspector (branch, remote, status)
          disk.ts         # size calculation, dependency folder detection
          cleaner.ts      # dependency deletion
          launcher.ts     # editor/terminal/file-manager launching
          guard.ts        # safety guard: path validation, scope checks
          platform.ts     # linux / wsl / windows detection and adapters
        lib/              # shared utilities
    web/                  # Vite React SPA
      src/
        routes/           # dashboard, cleanup, settings, onboarding
        components/       # repo card, filters, dialogs, scan progress
        api/              # typed client over the shared contract
    shared/               # zod schemas + TS types shared by server and web
```

Rationale: the shared package makes API request/response types a single source of truth.
Each service is a small, independently testable unit with one purpose.

## 4. Data Storage

Database file: `~/.config/lunor/lunor.db` (Linux/WSL) or `%APPDATA%\lunor\lunor.db` (Windows), overridable with `--db`.
Schema follows PRD Section 19: `selected_folders`, `repos`, `dependency_folders`, `repo_events`, `settings`.

Additions beyond the PRD schema:

- Indexes: `repos(selected_folder_id)`, `repos(last_opened_at)`, `repos(deps_size_bytes)`, `dependency_folders(repo_id)`, `repo_events(repo_id, created_at)`.
- `repos.stack_markers` stores a JSON array of marker types (D5).
- Search uses SQLite FTS5 over repo name, path, and note, kept in sync with triggers.
  FTS5 comfortably meets the "fast for thousands of repos" requirement (FR4).
- Timestamps are ISO 8601 UTC strings.
- IDs are UUIDv7 (time-ordered, generated in the server).

## 5. Core Services

### 5.1 Scanner

Purpose: given enabled selected folders, find repositories and upsert them.

Algorithm:

1. Breadth-first walk from each enabled selected root, with `maxDepth` from settings (default 6).
2. A directory containing `.git` is a repo; do not descend into it further (nested scanning is off by default, D8).
3. Never descend into the skip list (`node_modules`, `.venv`, `venv`, `.next`, `dist`, `build`, `target`, `.git`, `.cache`, plus user-configured ignores).
4. Never follow symlinks (prevents scope escape and cycles).
5. For each repo found: collect name, path, marker files (D5), last modified time, then queue size and git inspection.
6. Repos previously indexed under the root but no longer found are marked missing (surfaced in UI, not silently dropped).

Execution model:

- Scans run inside the server process on a job queue (one scan job at a time; a second trigger for the same root is coalesced).
- Directory walking and size calculation use `fs/promises` with bounded concurrency (default 8 concurrent directory reads) so the event loop and UI stay responsive.
- Scan state (`queued`, `running` with counts, `done`, `failed`) is exposed at `GET /api/scans/current` and polled by the UI.
- Scans are interruptible: a cancel flag is checked between directory batches, and `POST /api/scans/cancel` sets it.
- Permission errors on a subdirectory are recorded and skipped, never fatal.

Size calculation:

- Total repo size and per-dependency-folder sizes are computed by walking and summing file sizes.
- Results are cached in the DB; rescan recomputes only repos whose root mtime changed, when detectable, and otherwise recomputes on manual rescan of that repo.
- Size work is the slowest phase, so it runs as a second pass after discovery, letting cards appear quickly with sizes filling in.

### 5.2 Git Inspector

Runs `git` via `execa` with an argument array, `cwd` set to the repo path, and a 5-second timeout per command.

- Branch: `git rev-parse --abbrev-ref HEAD`.
- Remote: `git remote get-url origin` (first remote as fallback).
- Status: `git status --porcelain` mapped to `clean` / `dirty` / `unknown` (unknown on timeout or error).

If the `git` binary is absent, all git fields are `unknown` and the UI shows a hint.
Deeper status (unpushed, behind) is V2 per the deferred-scope document.

### 5.3 Dependency Cleaner

- Deletes only `dependency_folders` rows whose `type` is in the known-safe list (PRD Use Case 5) resolved from the DB by ID.
- Re-validates before deleting: path still exists, is a directory, is inside the owning repo path, repo is inside an enabled selected folder, and the final path segment still matches the known-safe folder name.
- Deletion is permanent via `fs.rm(path, { recursive: true })` (D3), after the frontend confirmation flow.
- Records a `deps_deleted` event with freed bytes, updates `deps_size_bytes`.

### 5.4 Launcher

Launches external tools from command templates stored in settings, with `{path}` substitution.

- Templates are parsed into an argument array; `{path}` is substituted as a whole argument, never string-concatenated into a shell line.
- No shell is ever invoked (`execa` without `shell: true`).
- Defaults per platform (adjusted by the platform adapter): VS Code `code {path}`, file manager `xdg-open` / `explorer.exe` / (macOS later `open`), terminal must be configured by the user on Linux with sensible first-run suggestions (`gnome-terminal`, `konsole`, `ghostty`), and Windows defaults to `wt -d {path}`.
- Every launch records a `repo_events` row and updates `last_opened_at` and `open_count`.
- Missing binaries produce a structured error the UI renders with a fix hint (e.g. "VS Code CLI not found; install the `code` command").

### 5.5 Safety Guard

Single choke point for every filesystem mutation and launch action.

Checks, in order:

1. Resolve repo ID (never a path) from the request to a DB row.
2. `fs.realpath` the stored path; reject if it escapes the owning selected folder root (symlink or move defense).
3. Confirm the owning selected folder exists in the DB and is enabled.
4. Confirm the path still exists on disk and is a directory.
5. For delete-deps, apply the cleaner-specific re-validation (5.3).

The frontend never sends paths for actions; it sends IDs.
This implements PRD Sections 8 and 24 mechanically rather than by convention.

### 5.6 Platform Adapter

Detects the runtime environment once at boot: `linux`, `wsl` (via `/proc/version` containing `microsoft`), or `win32`.
Provides: default command templates, path display helpers (`wslpath` conversion for opening Windows tools from WSL), and the file-manager opener.
All platform conditionals live in this module; services stay platform-agnostic.

## 6. API Design

Endpoints follow PRD Section 18 with these clarifications:

- `POST .../scan` and `scan-all` return `202` with a scan job ID; progress is polled at `GET /api/scans/current`.
- `POST /api/scans/cancel` cancels the running scan.
- `copy-path` has no endpoint; the frontend uses the Clipboard API (D6).
- `POST /api/repos/:id/delete` is not implemented in MVP (D4); the route is reserved.
- All request/response bodies are zod schemas in `packages/shared`; validation failures return `400` with field errors.
- Errors use a uniform envelope: `{ error: { code, message, hint? } }`.
- CORS is disabled; the SPA is same-origin.
- Server binds `127.0.0.1` only.

## 7. Frontend Design

Routes:

- `/onboarding` shown when zero selected folders exist: add folders, start first scan.
- `/` dashboard: search bar, filter chips (canonical names from PRD Use Case 9), sort dropdown, sections (Pinned, Recently Modified, Recently Opened, Cleanup Candidates, All Repos), repo cards with quick actions and hover detail.
- `/cleanup` cleanup dashboard: totals, ranked candidates, per-repo and multi-select dependency deletion with a confirmation dialog listing exact folders and sizes.
- `/settings` selected folders CRUD, command templates, archive folder, scan depth, ignore patterns, dependency patterns, toggles for git checks and usage tracking.

State handling:

- TanStack Query caches repo lists; scan progress polls every second while a scan runs.
- Filter and sort state persist in the URL query string (shareable, refresh-safe), satisfying Use Case 9.
- Search input debounced 200 ms, executed server-side via FTS5.

Destructive-action UX:

- Dependency deletion dialog lists each folder, its absolute path, its size, and the total, with an explicit confirm button (PRD FR7).
- Archive dialog warns on dirty git status and confirms the destination when moving.

## 8. Error Handling Strategy

- Services throw typed errors (`ScanError`, `GuardError`, `LaunchError`, `GitError`) with stable `code` values; a Fastify error handler maps them to the error envelope and correct HTTP status.
- Scanner treats per-directory failures as warnings attached to the scan result, never aborting the whole scan.
- Missing selected folders render a warning banner on the dashboard rather than failing (PRD Section 8).
- The frontend surfaces every failed action as a toast with the server-provided hint.

## 9. Testing Strategy

- Unit tests (Vitest): guard checks (the highest-value tests in the project), scanner walk logic against fixture directory trees created in temp dirs, launcher template parsing, classification logic (active/warm/stale/cleanup-candidate thresholds from PRD Section 20).
- Integration tests (Vitest): API routes against a real temp SQLite DB and temp filesystem fixtures, including the full delete-deps flow verifying source files survive.
- E2E tests (Playwright): onboarding, scan, search/filter, open action (stubbed launcher), dependency cleanup confirmation flow.
- Safety regression suite: dedicated tests asserting that path traversal, symlinked repos, disabled folders, and stale IDs are all rejected by the guard.
- CI note: tests must pass on Linux and Windows runners (D2).

## 10. Performance Targets

- 1,000 repos: dashboard list renders under 200 ms from SQLite (list virtualization on the All Repos section).
- Discovery pass for a root with 200 repos completes under 10 s on an SSD; size pass may continue in the background.
- UI remains interactive during scans (bounded-concurrency walking, job queue).

## 11. Security Model Summary

- Loopback-only HTTP server, no auth in MVP (localhost trust boundary), LAN access is an open question deferred to V2.
- No shell execution; argument-array process spawning only.
- All mutations gated by the Safety Guard (Section 5.5), IDs-not-paths API contract.
- No telemetry, no external network calls.

## 12. Milestones

Mapped to PRD Section 28 build order:

1. Foundation: workspace scaffold, DB schema + migrations, selected-folder CRUD, scanner discovery pass, repo list UI.
   Verify: repos from two fixture roots appear; unselected folders never scanned.
2. Actions: launcher + platform adapter, open-in-editor/terminal/file-manager, usage tracking.
   Verify: events recorded; missing-binary errors render hints.
3. Cleanup: dependency detection, size pass, cleanup dashboard, guarded permanent deletion.
   Verify: integration test proves only known-safe folders are removed.
4. Organization: notes, pins, filters, sorting, archive state, FTS5 search.
   Verify: URL-persisted filters; search over name/path/note.
5. Safety and polish: git checks, confirmation flows, settings page, scan progress UI, empty states, Windows-native pass.
   Verify: safety regression suite green on Linux and Windows.

## 13. Out of Scope

Everything deferred is catalogued in `docs/lunor-deferred-scope.md`, including v1.1 (repo delete, macOS), V2, V3, explicit non-goals, and remaining open questions.
