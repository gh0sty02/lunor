# Lunor Design

Status: draft for review.
Date: 2026-07-06.
Method: Layers of Product Design (conceptual model → interaction structure → surface), taste rules adapted from award-tier dashboard practice.
Scope: MVP UI only.
Decisions here extend the PRD Decisions Log (D11-D14 recorded below).

---

## 1. Conceptual Model

The load-bearing layer.
Every screen, label, and API name uses this vocabulary exactly.

### Objects

| Object | What it is | Key states |
|--------|------------|-----------|
| Scan Folder | A root directory the user told Lunor to watch | enabled, disabled, missing (deleted on disk) |
| Repo | A discovered git repository | activity: active / warm / stale / dead candidate; flags: pinned, archived, missing |
| Dependency Folder | A regenerable artifact dir inside a repo (`node_modules`, `.venv`, ...) | present, deleted |
| Note | User-written memory attached to one repo | exists or empty; never auto-generated in MVP |
| Scan | A job walking enabled scan folders | queued, discovering, sizing, done, cancelled, failed |
| Event | Immutable record of something Lunor did (open, cleanup, archive) | append-only |

### Vocabulary rules

- "Scan Folder" in all UI copy, not "selected folder" / "root" / "source" (PRD uses these interchangeably; UI must not).
- "Clean" means delete dependency folders only. Never use "clean" for repo archive or delete.
- "Archive" never moves data off disk unless the user chose a destination; the badge says "Archived", not "Inactive".
- Activity states are computed, never user-set; pin and archive are user-set, never computed. The UI must not blur this line.

### Temporal semantics (decided, not deferred)

- Sizes are two-phase: a repo card may exist before its size is known. Unknown size renders as a subtle `calculating...` shimmer, never `0 B`.
- Dependency deletion is permanent (D3); the confirm dialog says "permanently delete", never "remove" or "clear".
- A repo missing on disk stays in the list with a `missing` state and a "Remove from index" affordance - Lunor never silently drops rows.
- All timestamps display as relative ("2 days ago") with absolute ISO on hover.

## 2. Interaction Structure

### Places

```txt
/onboarding   first run only: add scan folders, start first scan
/             dashboard: search, filter chips, sections, repo grid/list
/cleanup      totals + ranked candidates + multi-clean flow
/settings     scan folders, command templates, patterns, toggles
[side panel]  repo detail: overlays right side of / and /cleanup
```

### Repo detail is a click side panel, not a hover overlay (D11)

Clicking a card or row opens a right-side panel (420 px): full path, branch, remote, activity state, size breakdown, note editor, cleanup recommendation, event history, all actions.
Hover shows only a one-line tooltip with the full path.
Rationale: hover overlays misfire, cannot host a note editor, and are unreachable via keyboard; the panel is stateful, escapable (Esc), and deep-linkable (`/?repo=<id>`).

### Presentation: cards + list toggle (D12)

- Browse sections (Pinned, Recently Modified, Recently Opened, Cleanup Candidates) render as card rows: max one row each, horizontally scrollable, 4-5 visible cards.
- All Repos renders as a dense virtualized list (table semantics: name, badges, modified, size, deps, status, actions) with a card-grid toggle persisted in localStorage.
- At 1,000 repos the list is the primary surface; cards are the shop window.

### Flow rules

- Post-action state: every action resolves visibly in place - open actions flash the card border and bump "Opened just now"; clean updates the size in the row without reload.
- Optimistic updates for pin, note, archive flag (instant UI, rollback toast on failure); pessimistic for anything touching disk (clean, archive-move) - spinner in the confirm button, UI changes only on server success.
- Scan lifecycle is ambient: a slim progress strip docks under the header while scanning (repos found / folders walked, cancel button), never a modal. Cards appear as discovered.
- Every place designs its empty, loading, partial, and error states explicitly:
  - Dashboard empty (no folders) → redirect to onboarding.
  - Dashboard empty (folders, zero repos) → "No repositories found in your scan folders" + rescan and add-folder actions.
  - Search empty → "Nothing matches" + clear-filters affordance.
  - Missing scan folder → warning banner above sections, dismissible per folder.
  - Failed action → toast with server hint, never a silent no-op.

### Destructive flow (clean dependencies)

1. Trigger from row, panel, or cleanup page.
2. Dialog lists every folder: type badge, absolute path, size; grand total pinned at the bottom.
3. Confirm button is labeled with the consequence: `Permanently delete 1.2 GB`.
4. During deletion the dialog shows per-folder progress; on completion it shows freed space and closes on acknowledgment.
5. Bulk clean uses the same dialog with repo grouping; partial failure lists failed folders and leaves them checked for retry.

## 3. Surface

### Direction (D13)

Dark dev-tool.
Near-black layered surfaces, hairline borders, a single accent, generous negative space.
Calm instrument, not a landing page: no scroll theatrics, no hero, no marquees.
The one cinematic moment is onboarding - large type, centered, breathing room.

### Color tokens

```txt
--bg          #0A0A0B   app background
--surface-1   #111113   cards, list rows
--surface-2   #18181B   panel, dialogs, inputs
--border      #26262B   hairline borders (1px)
--text-1      #EDEDEF   primary text
--text-2      #8B8B93   secondary text (metadata, timestamps)
--accent      #7C8CF8   moonlight indigo: focus rings, active filter, primary buttons, pinned star
--ok          #4ADE80   clean git status, freed space
--warn        #FBBF24   dirty status, stale, missing-folder banner
--danger      #F87171   destructive confirm buttons, high-risk warnings only
```

Rules: accent appears on at most one primary action per view; `--danger` is reserved for destruction, never decoration; status colors render as small dots plus text, never colored card backgrounds; text contrast is AA minimum on every surface (primary buttons: dark text `#0A0A0B` on accent).

### Typography (D14)

- UI: Geist. Body 14 px / 1.5, metadata 12.5 px, section headers 13 px semibold tracking-wide (real words: "Pinned", "Cleanup Candidates" - never numbered meta-labels), page titles 20 px.
- Data: Geist Mono for paths, branch names, sizes, and counts - tabular numerals keep size columns scannable.
- Repo name is the card's only large element: 15 px semibold, truncated with tooltip.
- No text wall exceeds 65 ch; panel body max-width caps line length.

### Spacing and shape

- 4 px base grid; card padding 16 px; section gap 40 px; page gutter 24 px.
- Radius: 8 px cards, 6 px buttons/inputs, 12 px panel and dialogs.
- Shadows barely exist (dark theme): elevation is expressed by surface step + border, plus one soft ambient shadow on the panel and dialogs only.

### Card anatomy

```txt
┌────────────────────────────────┐
│ ● repo-name             ☆ pin  │  status dot + name (15px) + pin toggle
│ node · react                   │  marker badges (12px mono, muted)
│ 2d ago · 1.8 GB · deps 920 MB  │  one metadata line (mono, --text-2)
│ ⌥ main · 4 modified            │  branch + git status
│ [Code] [Term] [Files] [⋯]      │  actions on hover/focus-within only
└────────────────────────────────┘
```

Action buttons stay hidden until hover or keyboard focus; the card stays quiet at rest.
List rows carry the same data as columns, 36 px row height, same hidden-until-hover actions.

### Motion

Restraint is the taste.
- Durations 150-250 ms, `ease-out`, distance under 8 px. Nothing animates on scroll.
- Panel slides in 240 ms; dialogs fade+scale from 0.98; card hover lifts border color, not the card.
- Size "calculating" shimmer and scan progress strip are the only looping animations, both subtle.
- `prefers-reduced-motion` disables all of it.

### Keyboard and accessibility

- Full keyboard path: `/` focuses search, arrows traverse the list, Enter opens the panel, Esc closes it.
- Every action reachable by tab; focus ring is the accent, 2 px, never suppressed.
- Filter chips are toggle buttons with `aria-pressed`; the scan strip is `role="status"`.
- Destructive dialogs trap focus and default-focus the cancel button.

## 4. Decisions Added

| ID | Decision | Rationale |
|----|----------|-----------|
| D11 | Repo detail is a click side panel; hover gives only a path tooltip (supersedes PRD hover-overlay wording) | Hover overlays misfire, exclude keyboard/touch, and cannot host note editing |
| D12 | Browse sections use cards; All Repos is a virtualized dense list with a grid toggle | Cards do not scale to 1,000 repos; list density is the primary surface |
| D13 | Dark dev-tool visual direction, single indigo accent, no scroll animation | Calm instrument for daily use; fits product name and audience |
| D14 | Geist + Geist Mono type pair | Built for dev tools; tabular numerals for size/date columns; Inter avoided deliberately |

## 5. Open UI Questions

1. Onboarding folder input: native directory picker is unavailable to a browser for arbitrary paths - MVP uses a validated text path input with autocomplete from `$HOME` subdirectories. Acceptable, or invest in a server-driven folder browser dialog in v1?
2. Light theme: deferred entirely (dark-only MVP) - revisit with v1.1.
