# Lunor UI Redesign - Design

Date: 2026-07-06.
Status: approved pending final read-through.
Scope: web package only (`packages/web`). No new phase-5 backend work except two small `repos`/`scan-folders` query tweaks noted below.
Reference: existing `docs/design.md` (Phase 1 surface direction) is superseded in the areas this doc covers; sections it doesn't touch (destructive-flow rules, vocabulary, keyboard model) still stand.

## Why

The shipped Phase 1-4 UI reads as an unstyled scaffold rather than a finished product: flat black/gray with a single weak accent, no real font (the `"Geist"` font-family was never actually loaded, so everything silently fell back to the OS default sans), a text-only interface with no icons, inconsistent nav layout that visibly shifts between screens, no way to add a second scan folder after onboarding, and components (search input, repo card, list container) that don't fit their content. Target bar: Linear's dashboard - dark, dense, purposeful color, real type system.

## Approach

Direct restyle plus two small structural fixes (shared header, folder management). Not a framework change, not a new routing model. `packages/web` keeps TanStack Router + Query; only visuals, the header component, the filter bar, and two server query params change.

## 1. Type and color system

**Font**: `@fontsource/inter` (npm package, self-hosted, no runtime network fetch - installed like any other dependency, consistent with the project's no-telemetry/local-only posture). Weights 400/500/600/700. Replaces the dead `"Geist"` reference.

**Palette** (replaces the current 8-token set):
```
--bg:             #0A0A0B
--surface-1:      #131316   cards, list rows
--surface-2:      #1C1C1F   panels, dialogs, inputs
--surface-3:      #232326   hover / elevated state
--border:         #26262B
--border-strong:  #34343B   hover border
--text-1:         #F2F2F3   primary text
--text-2:         #9A9AA2   secondary text (metadata)
--text-3:         #6E6E76   placeholder / disabled
--accent:         #5E6AD2   primary actions, focus ring, active states
--accent-soft:    rgba(94,106,210,0.12)   active chip / hover fill
--ok:             #4CC38A
--warn:           #F2B94D
--danger:         #F2555A
```
Rationale for the accent change (`#7C8CF8` → `#5E6AD2`): the old value is a pale periwinkle that reads as "unfinished" at low saturation against near-black; `#5E6AD2` is closer to Linear's actual brand indigo and holds contrast better as a focus ring, dot, and button fill.

Status is never color-only: every dot/badge pairs with an icon or label (existing design.md rule, currently violated by the bare pin-star and activity dot).

## 2. Icons

Add `lucide-react` (already installed for the Side Panel in the previous pass) across the rest of the UI that's currently bare text:
- Nav: `LayoutDashboard` (Dashboard), `Trash2` (Cleanup).
- Header: `FolderPlus` (Add Folder), `RefreshCw` (Scan All).
- Search input: `Search` icon prefixed inside the input; `X` clear button when non-empty.
- Filter chips: one icon per filter (`LayoutGrid` All, `Star` Pinned, `Clock` Recently Opened/Modified, `Archive` Archived, `HardDrive` Heavy, `Link2Off` No Remote, `GitBranch` Dirty, `AlertTriangle` Missing, `Flame`/`Timer` Stale, `Trash2` Cleanup Candidates).
- Repo card / list row action buttons: `Code2`, `Terminal`, `FolderOpen` (matching the Side Panel from the last pass - currently the card/list buttons are bare "Code"/"Term"/"Files" text with no icon).
- View toggle: `LayoutGrid` / `LayoutList`.

## 3. Nav: static header, no layout shift

Root cause of "nav changes when I click Cleanup": `Dashboard.tsx`'s header renders `nav + Scan All button` in a flex row; `Cleanup.tsx`'s header renders only `nav`. Switching screens changes the width of the right-hand cluster, so the nav links visibly jump.

Fix: extract `packages/web/src/components/AppHeader.tsx`, used by both screens. Nav links always render in the same slot; the screen-specific action (Scan All) renders in a fixed-width trailing slot that's simply empty on Cleanup instead of absent, so the nav never reflows. Active-link styling is computed from `useMatch`/router state, not hardcoded per screen file.

## 4. Scan folder management (header popover)

"Add Folder" button in `AppHeader` opens a popover (not a route): text input + Add button at top, list below of every existing scan folder with a path, an enable/disable toggle, and a remove (×). Backed entirely by existing routes - `POST /api/scan-folders`, `PATCH /api/scan-folders/:id` (`isEnabled`), `DELETE /api/scan-folders/:id`. No server change.

Reachable from Dashboard and Cleanup at any time (closes UX-14/UX-1/UX-13 from `docs/lunor-ux-debt.md`).

## 5. Multi-folder filter

Replace `FilterBar`'s single `<select>` with a custom multi-select (checkbox list in a popover, trigger shows "All folders" / "1 folder" / "N folders"). 

Server change (small): `packages/server/src/routes/repos.ts` - `folder` query param becomes comma-separated ids; `row.scanFolderId === folder` becomes `folderIds.includes(row.scanFolderId)` when the list is non-empty. `packages/shared` gains no new type (still a string query param, just multi-valued).

## 6. Filter bar: top 3 + overflow

Visible chips: `All`, `Pinned`, `Stale` (highest-value per the object model). Remaining 8 filters move into a "More filters" dropdown button; if the active filter is one of the 8, it renders as its own chip next to the dropdown (so the active state is never hidden).

## 7. Component fit-and-finish

- **Search input**: icon prefix, proper focus ring (accent, 2px), clear button, height aligned with the folder/sort controls next to it.
- **Repo card**: remove the dead space below the metadata lines - card height becomes content-driven (`h-auto`), not a fixed min-height; tighten internal spacing to the 4px grid design.md already specifies.
- **List view container**: height becomes `min-content` up to `70vh` instead of always reserving `min(70vh, 640px)` - a single row no longer sits in a near-empty 640px box.
- **Default view**: `Dashboard`'s view-mode default flips from `"list"` to `"grid"` (`localStorage.getItem("lunor-view")` still overrides once the user picks explicitly).

## 8. What's explicitly out of scope

- No new `/settings` route (folder management is a header popover per the approved decision).
- No light theme / theme toggle.
- No changes to Cleanup's candidate ranking logic, side-panel data flow, or delete/archive semantics - this pass is visual plus the two structural fixes above.
- Phase 5 backend items (git inspector, real Settings page, archive-move) are unaffected and remain separately owned.

## Testing

No new automated tests for pure visual changes. The two server query changes (`repos.ts` multi-folder filter) get a focused test extending `packages/server/test/repo-query.test.ts`. Manual verification: typecheck, lint, build, then a `curl`-driven check of the new `folder` query behavior (Playwright/browser verification only on explicit request, per current session instruction to avoid spinning up the MCP browser unless asked).
