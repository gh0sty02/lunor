# PRD: Lunor - Local Repository Management Dashboard

> **Revision 1.1 (2026-07-06).** Resolved open contradictions and locked key decisions. See Section 30: Decisions Log.

## 1. Product Name

**Lunor**

Lunor is a local-first developer workspace dashboard for discovering, opening, cleaning, and remembering local code repositories.

The name is intentionally abstract and brandable rather than a literal combination of words like “RepoDeck,” “CodeShelf,” or “ProjectHub.” It should feel like a real product name, not a naive utility label.

### Why “Lunor”

- Short and easy to remember.
- Works well as a CLI command: `lunor`.
- Does not limit the product to only repositories.
- Leaves room for future expansion into workspace memory, repo summaries, AI-agent launchers, cleanup recommendations, and local project intelligence.
- Feels polished enough for an open-source developer tool.

### Working positioning

```txt
Lunor is a local command center for every codebase on your machine.
```

### CLI

```bash
lunor
```

### Local URL

```txt
http://localhost:3333
```

---

## 2. One-Line Summary

Lunor is a local-first web dashboard that scans user-selected folders for code repositories, shows them in a clean browser UI, tracks usage and disk size, and helps developers open, organize, summarize, clean dependencies, archive, or safely delete stale projects.

---

## 3. Problem Statement

Developers often accumulate many code repositories across multiple folders over time. These include active work projects, learning experiments, old side projects, interview prep repos, cloned libraries, abandoned prototypes, and temporary test projects.

Over time, this creates several problems:

1. It becomes hard to remember what each repo was for.
2. Repos are scattered across multiple directories.
3. Heavy dependency folders like `node_modules`, `.venv`, `.next`, `dist`, and `target` consume a large amount of disk space.
4. Developers do not know which repos are still active and which are stale.
5. Deleting repos is risky because some may contain uncommitted or unpushed work.
6. Opening a repo in terminal, VS Code, file manager, or GitHub requires repetitive manual navigation.
7. There is no local “project dashboard” similar to Vercel, where all projects are visible in one place.
8. Existing filesystem search or file explorers do not understand project context, dependencies, repo status, or usage history.

Lunor solves this by giving developers a single local web dashboard for discovering, opening, cleaning, and managing local code repositories.

---

## 4. Target Users

### Primary User

A software developer who has many local code repositories across multiple folders and wants a central place to manage them.

### Secondary Users

- Freelancers managing multiple client projects.
- Students learning multiple technologies.
- Open-source contributors.
- Developers using WSL/Linux/macOS/Windows with many cloned repos.
- AI-agent power users who frequently open projects in Codex, Claude, Cursor, VS Code, or terminal.

---

## 5. Goals

Lunor should help the user:

1. See all local code repositories from selected folders in one browser dashboard.
2. Quickly understand what each repo is about.
3. Open any repo in terminal, VS Code, file manager, or Git remote.
4. Identify stale, unused, or forgotten repos.
5. Identify heavy dependency folders consuming disk space.
6. Delete dependencies safely without deleting source code.
7. Archive or delete repos with strong safety checks.
8. Attach short notes or summaries to repos.
9. Track usage, including when a repo was last opened.
10. Make local repo cleanup safer and less tedious.
11. Avoid scanning unrelated directories, system folders, or the entire machine by default.

---

## 6. Non-Goals

The first version of Lunor should **not** try to solve everything.

The MVP will not include:

1. Cloud sync.
2. Multi-user accounts.
3. GitHub OAuth.
4. Full GitHub/GitLab/Bitbucket project management.
5. CI/CD deployment.
6. Remote server deployment.
7. Complex permission systems.
8. Automatic AI summaries in v1.
9. Arbitrary shell command execution from the browser.
10. Full IDE replacement.
11. Scanning the whole filesystem by default.
12. Scanning every directory on the machine automatically.
13. Managing repos outside user-selected folders.

Lunor is not meant to replace VS Code, GitHub Desktop, Vercel, or a terminal. It is a local project management layer above them.

---

## 7. Core Product Concept

The user runs Lunor locally:

```bash
lunor
```

Then opens:

```txt
http://localhost:3333
```

On first launch, the user selects one or more root folders where Lunor should look for code repositories.

Example selected folders:

```txt
~/Desktop/repo
~/projects
~/work
~/learning
/mnt/h/dev
```

Lunor scans **only these selected folders**. It does not scan the full machine, home directory, desktop, downloads folder, or unrelated directories by default.

The app recursively scans the selected folders, detects repositories, indexes metadata, calculates disk usage, identifies dependency folders, and displays the discovered repos in a visual dashboard.

Each repo appears as a card with quick actions:

```txt
Open in Terminal
Open in VS Code
Open in File Manager
Open Git Remote
Delete Dependencies
Archive Repo
Edit Note
```

Delete Repo is deferred to v1.1 (see FR9 and Decisions Log D4).

Clicking a card opens a detail side panel with repo note, stack, last modified date, dependency size, git status, and actions; hover shows only a full-path tooltip (D11, see `docs/design.md`).

---

## 8. Folder Selection and Scan Scope Requirement

Lunor must scan only the folders explicitly selected by the user.

The app should not scan the entire filesystem, home directory, desktop, downloads folder, or any system directory by default. Repository discovery must be limited to the root folders added by the user in the app settings or onboarding flow.

### Requirement

The user should be able to select one or more folders where Lunor should look for code repositories.

Example selected folders:

```txt
~/Desktop/repo
~/projects
~/work
/mnt/h/dev
```

Lunor should recursively scan only these selected folders and detect repositories inside them.

### Acceptance Criteria

- User can add a folder to the scan list.
- User can remove a folder from the scan list.
- User can view all selected scan folders.
- User can manually trigger a scan for one selected folder.
- User can manually trigger a scan for all selected folders.
- Lunor does not scan folders that were not selected by the user.
- Lunor does not scan the entire home directory unless the user explicitly selects it.
- Lunor does not scan system folders by default.
- If a selected folder no longer exists, Lunor shows a warning instead of failing silently.
- If Lunor does not have permission to read a selected folder, it should skip that folder and show a permission error.
- Repositories found outside selected folders should not appear in the dashboard.
- Cleanup, archive, and delete actions should be available only for repos discovered inside selected folders.

### UX Flow

During first launch, Lunor should show an onboarding screen:

```txt
Choose folders where Lunor should look for code repositories.

[ Add Folder ]

Selected folders:
- ~/Desktop/repo
- ~/projects
```

The user should be able to change these folders later from Settings.

### Safety Rule

All scan, cleanup, archive, and delete actions must be restricted to repositories discovered inside user-selected scan folders.

Lunor should never perform filesystem actions on arbitrary paths passed from the frontend.

---

## 9. User Personas

### Persona 1: Active Full-Stack Developer

This user works on several active work projects, side projects, and experiments. They need fast access to repos and want to avoid wasting time navigating folders.

Needs:

- Open repo quickly.
- See recently modified projects.
- Know which project is which.
- Pin active repos.
- Open terminal or VS Code immediately.

### Persona 2: Disk Cleanup Developer

This user has many stale projects consuming disk space due to `node_modules`, `.venv`, `.next`, and build folders.

Needs:

- See total dependency size.
- Delete dependencies without deleting source code.
- Identify repos not opened recently.
- Clean several stale repos safely.

### Persona 3: Learning/Experimentation Developer

This user creates many experimental repos while learning technologies.

Needs:

- Add notes explaining why a repo exists.
- Mark repos as learning/archive/delete-later.
- Search by stack, note, or project purpose.
- Avoid losing useful old experiments.

### Persona 4: AI-Agent Power User

This user often opens repos in Codex, Claude, Cursor, or terminal-based agents.

Needs:

- Open repo in preferred tool.
- Generate repo context later.
- Store short repo summaries.
- Ask AI questions about a repo in future versions.

---

## 10. Key Use Cases

### Use Case 1: Select Folders to Scan

The user chooses exactly which folders Lunor should scan for code repositories.

Acceptance criteria:

- User can select one or more root folders.
- User can remove selected folders.
- User can disable scanning for a selected folder.
- User can rescan one selected folder or all selected folders.
- Lunor scans only selected folders.
- Lunor never scans the entire machine by default.

---

### Use Case 2: View All Repos

The user opens Lunor and sees every detected repository across configured root folders.

Acceptance criteria:

- User can add one or more root folders.
- App scans selected folders recursively.
- App detects Git repositories by `.git`.
- App displays repo name, path, last modified date, size, and actions.
- User can search repos by name/path/note/stack.
- Repositories outside selected folders do not appear.

---

### Use Case 3: Open Repo in VS Code

The user clicks “Open in VS Code” on a repo card.

Acceptance criteria:

- App runs `code <repo-path>` on the local machine.
- App records `last_opened_at`.
- App increments `open_count`.
- App shows a success or failure message.
- App handles missing VS Code CLI gracefully.

---

### Use Case 4: Open Repo in Terminal

The user clicks “Open in Terminal”.

Acceptance criteria:

- App opens the repo in the configured terminal.
- App supports at least one terminal command configurable by the user.
- Default Linux support should include a configurable terminal command.
- App records terminal open event.
- App does not allow arbitrary frontend-provided shell commands.

---

### Use Case 5: Delete Dependencies

The user clicks “Delete Dependencies”.

Acceptance criteria:

- App detects dependency/build folders inside the repo.
- App shows a confirmation dialog with exact folders and sizes.
- User must confirm before deletion.
- App deletes only known safe dependency/build folders.
- App never deletes source files.
- App records cleanup history.
- App updates dependency size after deletion.

Known dependency/build folders:

```txt
node_modules
.venv
venv
__pycache__
.next
dist
build
target
.turbo
.cache
coverage
.pytest_cache
.mypy_cache
.parcel-cache
.nuxt
.output
vendor
```

---

### Use Case 6: Delete Repo Safely

The user clicks “Delete Repo”.

Acceptance criteria:

- App checks Git status before allowing deletion.
- App warns if repo has uncommitted changes.
- App warns if repo has no remote.
- App warns if repo has unpushed commits, when possible.
- Default action should be “Move to Trash” or “Archive”, not permanent delete.
- Permanent delete should be hidden behind an advanced confirmation.
- User must type the repo name before permanent deletion.
- App records delete/archive event.

---

### Use Case 7: Add/Edit Repo Note

The user writes a short note for a repo.

Acceptance criteria:

- User can add, edit, and delete a note.
- Note is stored locally in Lunor database.
- Note appears on hover/card detail view.
- Notes are searchable.
- Notes are not written into the repo unless user explicitly chooses that in a future version.

Example note:

```txt
Old RAG experiment using FastAPI, pgvector, and LangChain. Useful for retriever reference. Do not delete yet.
```

---

### Use Case 8: See Cleanup Recommendations

The user opens the cleanup dashboard.

Acceptance criteria:

- App shows total repo size.
- App shows total dependency/build artifact size.
- App shows cleanup candidates.
- App ranks cleanup candidates by stale age and dependency size.
- User can delete dependencies from one repo or multiple repos.
- Bulk deletion requires confirmation.

Example recommendation:

```txt
old-rag-demo has not been opened in 143 days and has 1.2 GB of dependencies. Recommended action: delete dependencies, keep source code.
```

---

### Use Case 9: Filter Repos

User filters by repo status.

Required filters (canonical names, used consistently in FR5 and UI):

- All
- Pinned
- Recently Opened
- Recently Modified
- Stale
- Heavy
- Cleanup Candidates
- Archived
- No Remote
- Dirty Git Status

Acceptance criteria:

- Filters update the visible repo list.
- Search and filters can be combined.
- Filter state can be preserved in URL or local storage.

---

## 11. MVP Scope

The MVP should include:

### Selected Folder Management

- Add selected root folders.
- Remove selected root folders.
- View selected root folders.
- Enable/disable scanning for a selected folder.
- Trigger scan for one folder.
- Trigger scan for all selected folders.
- Do not scan unselected folders.

### Repository Discovery

- Scan selected folders recursively.
- Detect Git repos by `.git`.
- Store discovered repos in SQLite.
- Re-scan manually.
- Skip folders outside the configured scan scope.

### Dashboard

- Repo cards.
- Search.
- Basic filters.
- Recently modified section.
- Heavy dependencies section.
- Cleanup candidates section.

### Repo Metadata

Show:

- Name
- Absolute path
- Parent folder
- Selected root folder source
- Last modified date
- Last opened date
- Open count
- Total repo size
- Dependency size
- Current Git branch
- Git remote URL, if available
- Basic Git status: clean/dirty/unknown
- User note

### Actions

- Open in VS Code.
- Open in terminal.
- Open in file manager.
- Open remote URL.
- Copy path.
- Copy `cd` command.
- Delete dependencies.
- Archive repo.
- Edit note.
- Pin/unpin repo.

### Safety

- Confirmation before deleting dependencies.
- Strong confirmation before archiving/deleting repo.
- Never expose arbitrary shell command execution.
- Bind server to `127.0.0.1` by default.
- Restrict all filesystem actions to indexed repos inside selected folders.

---

## 12. V2 Scope

V2 can include:

1. AI-generated repo summaries.
2. Stack detection.
3. Tags.
4. Bulk cleanup.
5. Repo health score.
6. Duplicate repo detection.
7. Better Git status:
   - untracked files
   - uncommitted changes
   - unpushed commits
   - behind remote
8. “How to run this project” detection.
9. Custom actions per stack.
10. Command palette.
11. Open in Cursor/Windsurf/Zed/Neovim/Codex/Claude.
12. Export repo inventory as Markdown/CSV/JSON.
13. Scheduled background scan.
14. Optional nested repo scanning.
15. Optional non-Git project detection.

---

## 13. V3 Scope

V3 can include:

1. AI repo memory.
2. Ask questions about a repo.
3. Generate README.
4. Generate architecture summary.
5. Generate cleanup plan.
6. Generate onboarding guide.
7. Agent integration with Codex/Claude.
8. Local embeddings over repo summaries and notes.
9. Cross-repo search.
10. Local knowledge-base integration.

---

## 14. Functional Requirements

### FR1: Selected Folder Management

The user should be able to choose exactly which folders Lunor scans for code repositories.

Fields:

- Folder path
- Created date
- Last scanned date
- Number of repos found
- Scan enabled/disabled state

Rules:

- Lunor should scan only user-selected folders.
- Lunor should not scan the entire filesystem by default.
- Lunor should not scan the user’s home directory unless explicitly selected.
- Lunor should validate that the selected folder exists.
- Lunor should handle permission errors gracefully.
- Lunor should allow users to remove folders from the scan list.
- Lunor should allow users to temporarily disable scanning for a folder.
- User can trigger a manual scan for one folder or all selected folders.
- All discovered repositories must be linked to the selected folder they were found under.
- Filesystem actions must be restricted to repos discovered under selected folders.

---

### FR2: Repo Scanner

The scanner should recursively scan selected root folders and detect repositories.

Detection rules:

- A directory containing `.git` is a Git repo.
- Scanner should not scan inside detected repos for nested repos by default unless nested repo scanning is enabled.
- Scanner should skip common heavy folders:
  - `node_modules`
  - `.venv`
  - `venv`
  - `.next`
  - `dist`
  - `build`
  - `target`
  - `.git`
  - `.cache`

Scanner should collect:

- repo name
- path
- selected root folder
- last modified date
- repo size
- dependency size
- git branch
- git remote
- git status

---

### FR3: Repo Dashboard

The dashboard should display all repositories as cards.

Each card should show:

- Repo name
- Tech stack badges via lightweight marker-file detection (see D5: `package.json`, `pyproject.toml`, `requirements.txt`, `Cargo.toml`, `go.mod`, `pom.xml`, `build.gradle`, `Gemfile`, `composer.json`); deeper stack detection stays in V2
- Last modified date
- Last opened date
- Repo size
- Dependency size
- Git branch
- Git status
- Pinned state
- Quick actions

Detail side panel (opened on click; D11) should show:

- User note
- Full path
- Selected root folder source
- Remote URL
- Cleanup recommendation
- Last cleanup date

---

### FR4: Search

User should be able to search by:

- Repo name
- Path
- Note
- Summary
- Tech stack
- Remote URL

Search should be fast for hundreds or thousands of repos.

---

### FR5: Filters and Sorting

Required filters:

- All
- Pinned
- Recently Opened
- Recently Modified
- Stale
- Heavy
- Cleanup Candidates
- Archived
- Dirty Git Status
- No Remote
- Selected root folder

Required sorting:

- Recently modified
- Recently opened
- Largest repo size
- Largest dependency size
- Alphabetical
- Least recently opened
- Most opened

---

### FR6: Open Actions

The app should support opening a repo in external tools.

Supported MVP actions:

- Open in VS Code
- Open in terminal
- Open in file manager
- Open remote URL in browser
- Copy path (frontend clipboard API; no backend endpoint - see D6)
- Copy `cd` command (frontend clipboard API)

Action execution should happen only from predefined backend endpoints, except clipboard copy, which is a pure frontend operation.

---

### FR7: Dependency Cleanup

The app should detect dependency/build artifact folders and allow deletion.

Before deletion, app must show:

- Folder name
- Absolute path
- Size
- Total size to be deleted

The app should only delete known safe folders.

Deletion is permanent (not trash), since dependency/build folders are regenerable (see D3). Confirmation dialog is still mandatory.

After deletion:

- Update dependency size.
- Record cleanup event.
- Show freed disk space.

---

### FR8: Archive Repo

The user should be able to archive a repo.

Archive options:

1. Move repo to configured archive folder.
2. Mark repo as archived without moving.
3. Future option: compress repo.

MVP should support:

- Mark as archived.
- Optionally move to archive folder.

Before moving:

- Check Git status.
- Warn if dirty.
- Confirm destination.

---

### FR9: Delete Repo (deferred to v1.1 - see D4)

Repo deletion is dangerous and must be protected. MVP ships archive-only; this FR applies when delete lands in v1.1.

Requirements:

- Prefer move to Trash over permanent deletion.
- Warn about uncommitted changes.
- Warn about missing remote.
- Warn about unpushed commits when detectable.
- Require confirmation.
- Require typing repo name for permanent deletion.
- Record deletion event.

Decision (D4): archive-only in MVP. Move-to-trash delete with typed-name confirmation lands in v1.1 after safety checks are proven.

---

### FR10: Notes

User can attach a short note to each repo.

Requirements:

- Add note.
- Edit note.
- Delete note.
- Show note on hover/detail.
- Search note content.
- Store note in SQLite.

---

### FR11: Usage Tracking

Lunor should track when a repo is opened through the app.

Track:

- last opened in VS Code
- last opened in terminal
- last opened in file manager
- total open count
- last cleanup date
- cleanup count

This data powers stale/active classification.

---

### FR12: Folder Picker (added 2026-07-06, D15)

The user should never be forced to type an absolute path to add a scan folder.

Requirements:

- Backend exposes `GET /api/fs/browse?path=<abs>` returning subdirectories of the given path (read-only; directories only; hidden directories excluded; permission errors returned as an empty list with a warning flag).
- Default browse roots: the user's home directory, plus platform mounts (`/mnt/*` on WSL, drive roots on Windows).
- The endpoint never lists files, never follows symlinks, and performs no writes.
- Frontend renders a modal picker with breadcrumbs and folder navigation, used in onboarding and in folder management.
- A manual path text input remains available as an advanced fallback.
- The selected path is validated server-side exactly as before (`POST /api/scan-folders` rules are unchanged).

Acceptance criteria:

- User can add a scan folder without typing any path.
- Picker cannot navigate into unreadable directories (shows a permission notice instead of failing).
- Known UX debt is tracked in `docs/lunor-ux-debt.md` with phase ownership (D16).

---

## 15. Non-Functional Requirements

### Performance

- Should handle at least 1,000 repos.
- Initial scan should be interruptible.
- Scanning should skip heavy folders.
- UI should remain responsive during scans.
- Repo size calculation should be cached.
- Re-scan should update only changed repos where possible.
- Scanning should be limited to selected folders to avoid unnecessary filesystem traversal.

### Reliability

- Failed actions should show clear errors.
- Scanner should not crash on permission errors.
- App should handle deleted/moved repos gracefully.
- App should validate paths before destructive actions.
- App should show warnings for selected folders that no longer exist.

### Security

- Local-only by default.
- Bind server to `127.0.0.1`.
- No arbitrary command execution from frontend.
- Only allow predefined actions.
- Sanitize all paths.
- Ensure actions operate only on known indexed repos.
- Ensure known indexed repos are inside user-selected scan folders.
- Require confirmation for destructive operations.
- Never scan or mutate arbitrary filesystem paths sent by the frontend.

### Portability

Initial target (D2):

- Linux
- WSL (including WSL/Windows path interop via `wslpath`)
- Windows native (paths, Windows Terminal, `explorer.exe`, Recycle Bin)
- macOS later (v1.1+)

### Privacy

- All data stored locally.
- No cloud sync in MVP.
- No telemetry by default.
- No repo content sent to external services.
- User controls exactly which folders are scanned.

---

## 16. Suggested Tech Stack

### Decided MVP Stack (D1)

Frontend:

- Vite + React (SPA, served as static build by the backend)
- Tailwind CSS
- shadcn/ui
- TanStack Query for server state

Backend:

- Node.js 22 LTS, TypeScript
- Fastify
- SQLite via `better-sqlite3`
- Drizzle ORM

Local actions:

- Node `child_process.execFile` (never `exec` with string interpolation)
- Node `fs/promises`
- Node `path`
- `trash` npm package for repo delete in v1.1
- `open` npm package for opening files/URLs

Database:

- SQLite

Packaging:

- npm global package exposing `lunor` bin
- Single process: Fastify serves API and prebuilt SPA assets

Run command:

```bash
lunor
```

Local URL:

```txt
http://localhost:3333
```

---

## 17. High-Level Architecture

```txt
Browser UI
   ↓
Local HTTP API
   ↓
Repo Service
   ↓
Scanner Service
   ↓
SQLite Database
   ↓
Filesystem + Git + Shell Action Layer
```

### Main Modules

1. Web UI
2. API Server
3. Selected Folder Manager
4. Repo Scanner
5. Metadata Store
6. Git Inspector
7. Disk Usage Analyzer
8. Dependency Cleaner
9. External App Launcher
10. Safety Guard
11. Settings Manager

---

## 18. API Endpoints

### Selected Folders

```txt
GET    /api/selected-folders
POST   /api/selected-folders
PATCH  /api/selected-folders/:id
DELETE /api/selected-folders/:id
POST   /api/selected-folders/:id/scan
POST   /api/selected-folders/scan-all
```

### Repositories

```txt
GET    /api/repos
GET    /api/repos/:id
PATCH  /api/repos/:id
POST   /api/repos/:id/rescan
```

### Actions

```txt
POST /api/repos/:id/open-vscode
POST /api/repos/:id/open-terminal
POST /api/repos/:id/open-file-manager
POST /api/repos/:id/open-remote
POST /api/repos/:id/delete-deps
POST /api/repos/:id/archive
POST /api/repos/:id/delete        (v1.1 - see D4)
```

### Cleanup

```txt
GET  /api/cleanup/summary
GET  /api/cleanup/candidates
POST /api/cleanup/delete-deps
```

### Settings

```txt
GET   /api/settings
PATCH /api/settings
```

---

## 19. Database Schema

### Table: selected_folders

```sql
CREATE TABLE selected_folders (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  is_enabled INTEGER DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_scanned_at TEXT
);
```

### Table: repos

```sql
CREATE TABLE repos (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL UNIQUE,
  selected_folder_id TEXT,
  remote_url TEXT,
  current_branch TEXT,
  git_status TEXT,
  last_modified_at TEXT,
  last_opened_at TEXT,
  open_count INTEGER DEFAULT 0,
  size_bytes INTEGER DEFAULT 0,
  deps_size_bytes INTEGER DEFAULT 0,
  note TEXT,
  summary TEXT,            -- reserved for V2 AI summaries; unused in MVP (D7)
  stack_markers TEXT,      -- JSON array of detected marker types, e.g. ["node","python"] (D5)
  is_pinned INTEGER DEFAULT 0,
  is_archived INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (selected_folder_id) REFERENCES selected_folders(id)
);
```

### Table: dependency_folders

```sql
CREATE TABLE dependency_folders (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  path TEXT NOT NULL,
  type TEXT NOT NULL,
  size_bytes INTEGER DEFAULT 0,
  last_seen_at TEXT NOT NULL,
  FOREIGN KEY (repo_id) REFERENCES repos(id)
);
```

### Table: repo_events

```sql
CREATE TABLE repo_events (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  metadata_json TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (repo_id) REFERENCES repos(id)
);
```

### Table: settings

```sql
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

---

## 20. Repo Classification Logic

### Active Repo

A repo is active if:

```txt
last_opened_at is within 14 days
OR last_modified_at is within 14 days
```

### Warm Repo

```txt
last_opened_at is within 90 days
OR last_modified_at is within 90 days
```

### Stale Repo

```txt
not opened in 90+ days
AND not modified in 90+ days
```

### Dead Candidate

```txt
not opened in 180+ days
AND not modified in 180+ days
AND no uncommitted changes
```

### Cleanup Candidate

```txt
deps_size_bytes > 300 MB
AND repo is stale or warm
```

### High-Risk Delete

A repo is high-risk to delete if:

```txt
has uncommitted changes
OR has no remote
OR has unpushed commits
OR was modified recently
```

---

## 21. UX Requirements

### First Launch Onboarding

First launch should ask the user to select folders to scan.

Example:

```txt
Choose folders where Lunor should look for code repositories.

[ Add Folder ]

Selected folders:
- ~/Desktop/repo
- ~/projects

[ Start Scan ]
```

The app should not begin scanning until the user selects at least one folder and starts the scan.

### Dashboard Layout

Top area:

- Search bar
- Add folder button
- Scan button
- Cleanup summary
- Settings button

Main sections:

- Pinned
- Recently Modified
- Recently Opened
- Cleanup Candidates
- All Repos

Repo card:

- Name
- Stack badges
- Last modified
- Last opened
- Repo size
- Dependency size
- Git status
- Quick action buttons

Detail side panel (D11):

- Note (AI summary in V2)
- Full path
- Selected root folder source
- Branch
- Remote
- Cleanup recommendation

---

## 22. Example Repo Card

```txt
┌──────────────────────────────────────┐
│ Olio Marketplace                     │
│ Next.js · NestJS · PostgreSQL        │
│                                      │
│ Modified: 2 days ago                 │
│ Opened: yesterday                    │
│ Size: 1.8 GB                         │
│ Deps: 920 MB                         │
│ Branch: feature/booking-flow         │
│ Status: 4 modified files             │
│                                      │
│ [Terminal] [VS Code] [Clean] [...]   │
└──────────────────────────────────────┘
```

Hover detail:

```txt
Rental marketplace with time-based booking, auth, GraphQL API,
PostgreSQL, and availability logic.

Source folder: ~/Desktop/repo
Recommended: Keep active.
```

---

## 23. Settings

User should be able to configure:

```txt
Selected scan folders
Preferred terminal command
Preferred code editor command
Archive folder
Scan depth
Ignored folders
Dependency folder patterns
Enable/disable Git checks
Enable/disable usage tracking
```

Example terminal command setting:

```txt
ghostty --working-directory "{path}"
```

Example VS Code command:

```txt
code "{path}"
```

---

## 24. Safety Rules

### Scan Scope Safety

- Lunor scans only selected folders.
- Lunor does not scan the whole machine by default.
- Lunor does not scan the user’s home directory unless explicitly selected.
- Lunor does not scan system folders by default.
- Repositories outside selected folders should not appear in the dashboard.
- Cleanup, archive, and delete actions must be restricted to indexed repos inside selected folders.

### Destructive Actions

Destructive actions include:

- Delete dependencies
- Archive repo
- Delete repo
- Bulk cleanup

Rules:

- Always show what will be affected.
- Always ask for confirmation.
- Never delete files outside the selected repo.
- Never accept arbitrary paths from frontend.
- Resolve repo ID to path on backend.
- Confirm path is still valid.
- Confirm path belongs to a known indexed repo.
- Confirm known indexed repo belongs to an enabled selected folder.

### Repo Delete Protection

Before deleting:

- Run Git dirty check.
- Check remote URL.
- Check unpushed commits where possible.
- Warn user.
- Prefer move to Trash.
- Require typing repo name for permanent deletion.

---

## 25. Success Metrics

### Product Metrics

1. Number of selected folders configured.
2. Number of repos discovered.
3. Disk space identified as dependencies.
4. Disk space freed.
5. Number of repos opened through app.
6. Number of notes added.
7. Number of stale repos identified.
8. Number of cleanup actions performed.
9. Number of archived repos.

### User Value Metrics

1. User can find any repo in under 5 seconds.
2. User can free disk space without fear of deleting source code.
3. User can identify unused repos quickly.
4. User can remember what old repos were for.
5. User uses the dashboard as their starting point for local development.
6. User has confidence that Lunor only scans selected folders.

---

## 26. MVP Acceptance Criteria

The MVP is complete when:

1. User can add at least one selected folder.
2. App scans only selected folders.
3. App detects Git repos inside selected folders.
4. App displays repos in a browser dashboard.
5. User can search repos.
6. User can filter repos by selected folder.
7. User can view repo size and dependency size.
8. User can open a repo in VS Code.
9. User can open a repo in terminal.
10. User can delete dependency folders safely.
11. User can add/edit repo notes.
12. User can pin repos.
13. User can see cleanup candidates.
14. User can rescan one selected folder or all selected folders.
15. App stores metadata in SQLite.
16. App runs locally at `localhost`.
17. Destructive actions require confirmation.
18. Repos outside selected folders are not scanned, shown, cleaned, archived, or deleted.

---

## 27. Open Questions

Resolved (see Decisions Log):

1. ~~WSL and Windows paths in v1?~~ Yes, both (D2).
2. ~~Dependency deletion permanent or Trash?~~ Permanent with confirmation (D3).
3. ~~Nested repos by default?~~ Off by default, advanced setting (D8).
4. ~~Scanning on startup?~~ No automatic scan; manual trigger only in MVP. Scheduled scan is V2 (D9).

Still open (tracked in deferred-scope document):

1. Should the app be browser-only or packaged as a desktop app later?
2. Should repo notes be stored only in SQLite, or optionally as a `.lunor.md` file inside the repo?
3. Should Lunor detect non-Git projects?
4. Should AI summaries be local-only or allow external APIs later?
5. Should the app support multiple workspaces/profiles?
6. Should it integrate with Codex/Claude/Cursor in v2?
7. Should it support LAN access with auth, or stay localhost-only?
8. Should users be able to mark a selected folder as “work,” “personal,” “learning,” or “archive”?

---

## 28. Recommended Build Order

### Phase 1: Foundation

1. Create local Node server.
2. Create SQLite schema.
3. Add selected folder management.
4. Build repo scanner scoped to selected folders only.
5. Store discovered repos.
6. Display repos in UI.

### Phase 2: Useful Actions

1. Open in VS Code.
2. Open in terminal.
3. Open in file manager.
4. Copy path.
5. Open remote URL.

### Phase 3: Cleanup

1. Detect dependency folders.
2. Calculate dependency size.
3. Show cleanup candidates.
4. Delete dependencies with confirmation.
5. Record cleanup event.

### Phase 4: Organization

1. Add notes.
2. Add pinned repos.
3. Add filters.
4. Add sorting.
5. Add archive state.
6. Add selected-folder filter.

### Phase 5: Safety and Polish

1. Git dirty checks.
2. Delete/archive confirmation.
3. Error handling.
4. Settings page.
5. Better empty states.
6. Better scan progress UI.
7. Strong validation that all filesystem actions stay inside selected folders.

---

## 29. Future Vision

Lunor can evolve from a local repo dashboard into a full local developer workspace hub.

Future capabilities:

1. Repo memory.
2. AI-generated repo summaries.
3. “How to run this repo” detection.
4. Local architecture explorer.
5. Open repo in Codex/Claude/Cursor.
6. Ask questions across all local repos.
7. Detect duplicate projects.
8. Generate cleanup reports.
9. Generate onboarding docs.
10. Build local knowledge base from all repos.

Long-term positioning:

```txt
A local-first command center for every codebase on your machine.
```

Lunor should become the first place a developer opens before starting work on any local project.

---

## 30. Decisions Log

| ID | Decision | Rationale |
|----|----------|-----------|
| D1 | Stack: Fastify + Vite React SPA, TypeScript, better-sqlite3 + Drizzle | Small single-process CLI tool; fast startup; light npm install footprint |
| D2 | v1 platforms: Linux + WSL + Windows native; macOS v1.1+ | Matches primary user environments |
| D3 | Dependency deletion is permanent (with confirmation) | Dependency/build folders are regenerable; trashing multi-GB folders is slow |
| D4 | MVP is archive-only; repo delete (trash + typed-name confirm) lands v1.1 | Ship safety-critical delete only after checks are proven |
| D5 | MVP shows stack badges from marker files only; deep stack detection stays V2 | Marker detection is cheap and high-value |
| D6 | Copy path / copy cd command are frontend clipboard operations, no backend endpoint | Backend cannot write the browser clipboard |
| D7 | `summary` DB column reserved but unused in MVP; AI summaries are V2 | Avoids schema migration later without adding v1 scope |
| D8 | Nested repo scanning off by default, behind advanced setting | Predictable scan results and performance |
| D9 | No automatic scan on startup in MVP; manual triggers only | User control, avoids surprise disk churn; scheduled scan is V2 |
| D10 | Product renamed from "Nimbar" to "Lunor"; CLI is `lunor`, port stays 3333 | Owner decision (2026-07-06) |
| D11 | Repo detail is a click side panel; hover shows only a path tooltip | Hover overlays misfire, exclude keyboard/touch, cannot host note editing (`docs/design.md`) |
| D12 | Browse sections use cards; All Repos is a virtualized dense list with grid toggle | Cards do not scale to 1,000 repos (`docs/design.md`) |
| D13 | Dark dev-tool visual direction, single indigo accent, minimal motion | Calm daily instrument; fits name and audience (`docs/design.md`) |
| D14 | Geist + Geist Mono typography | Dev-tool optimized, tabular numerals (`docs/design.md`) |
| D15 | Scan folders are added via a server-driven folder picker (`GET /api/fs/browse`); manual path input demoted to advanced fallback | Typing absolute paths is error-prone, bad UX (FR12) |
| D16 | UX debt is tracked in `docs/lunor-ux-debt.md`; each item has a phase owner; quick fixes and folder management pulled into Phase 2 | Prevents silent accumulation of bad UX practices |
