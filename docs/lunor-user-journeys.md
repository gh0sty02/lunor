# Lunor User Journeys

Status: draft for review.
Date: 2026-07-06.
Scope: MVP only (PRD rev 1.1).
Personas from PRD Section 9.

---

## Journey 1: First Launch (all personas)

1. User installs: `npm i -g lunor`.
2. User runs `lunor`; terminal prints `Lunor running at http://localhost:3333`; browser opens automatically.
3. Zero folders configured, so the onboarding screen appears: "Choose folders where Lunor should look for code repositories."
4. User clicks **Add Folder**, enters `~/projects`, adds `/mnt/h/dev` too.
5. User clicks **Start Scan**.
6. Progress bar shows folders walked and repos found; cards appear as discovery completes, sizes fill in during the background size pass.
7. Dashboard is ready; user sees every repo across both roots.

Success: from install to populated dashboard in under two minutes, nothing outside the two selected folders scanned.

## Journey 2: Daily "open my project" (Persona 1: active developer)

1. User runs `lunor` (or tab already open).
2. Types part of the repo name in search, or spots it under **Pinned** / **Recently Opened**.
3. Clicks **VS Code** on the card; editor opens at the repo; `last_opened_at` and `open_count` update.
4. Alternatively clicks **Terminal** to open a shell there instead.

Success: repo found and opened in under 5 seconds (PRD user value metric 1).
Failure path: `code` CLI missing → toast with hint "VS Code CLI not found; install the `code` command."

## Journey 3: Disk cleanup (Persona 2)

1. User notices disk pressure; opens the **Cleanup** page.
2. Sees totals: overall repo size, total dependency size, ranked cleanup candidates ("old-rag-demo: not opened in 143 days, 1.2 GB deps").
3. Selects a candidate, clicks **Delete Dependencies**.
4. Confirmation dialog lists each folder (`node_modules`, `.next`), absolute path, size, and total to free.
5. User confirms; deletion runs; card updates with freed space; cleanup event recorded.
6. Repeats for other candidates.

Success: gigabytes freed, zero source files touched.
Safety: only known-safe folder types listed; guard re-validates every path before deletion.

## Journey 4: "What was this repo?" (Persona 3: learner)

1. User scans the **All Repos** section, sorted by least recently opened.
2. Hovers a card: full path, branch, remote, note (empty).
3. Opens it in the file manager to peek, remembers it, clicks **Edit Note**, writes "RAG experiment with pgvector. Keep for retriever reference."
4. Later finds it again by searching "pgvector" - notes are indexed.
5. For a repo worth keeping but done: clicks **Archive**; dialog warns if git status is dirty; user confirms; repo moves to the Archived filter.

Success: no repo is mysterious anymore; nothing deleted by accident (delete does not exist in MVP).

## Journey 5: Adding a new scan root later

1. User starts a new job, clones work repos into `~/work`.
2. Opens **Settings**, adds `~/work` to selected folders, clicks **Scan this folder**.
3. New repos appear tagged with their root; existing data untouched.
4. Months later removes the folder from settings; its repos leave the dashboard.

Edge: root folder deleted on disk → dashboard shows a warning banner, not a crash.

## Journey 6: Recurring hygiene (weekly, any persona)

1. User opens Lunor, clicks **Scan All**.
2. Scan runs; UI stays responsive; user keeps browsing; can cancel anytime.
3. Reviews **Cleanup Candidates** and stale filter, cleans deps, archives dead experiments, pins the active ones.

Success: repo collection stays legible with a five-minute weekly pass.
