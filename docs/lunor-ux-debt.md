# Lunor UX Debt Register

Status: audited 2026-07-06 against the Phase 1 codebase.
Each item: what is bad, why, the fix, and which phase plan owns it.
An item leaves this file when its phase plan ships.

---

## UX-1: Manual path entry for scan folders (reported by owner)

Where: `packages/web/src/screens/Onboarding.tsx` - bare text input, user must type an absolute path.
Why bad: typing absolute paths is error-prone, hostile to non-terminal users, and gives no discoverability of what is on disk.
Fix: server-driven folder picker - `GET /api/fs/browse` (read-only directory listing, `$HOME`-rooted plus platform mounts like `/mnt` on WSL, hidden dirs excluded) behind a navigable modal with breadcrumbs.
Text input stays as advanced fallback for unusual paths.
Owner: Phase 2 plan, Task about the picker.
PRD: FR12 / D15.

## UX-2: Blank screen while app loads

Where: `packages/web/src/App.tsx` returns `null` during the folders query.
Why bad: white/black flash with zero feedback; looks broken on slow disks.
Fix: skeleton header + shimmer rows, consistent with design.md loading-state rules.
Owner: Phase 2 plan (UX debt task).

## UX-3: Dashboard polls the server every 2 s forever

Where: `Dashboard.tsx` `refetchInterval: 2000` unconditionally.
Why bad: constant wasted requests when nothing changes; battery/CPU noise for a daily-open tab.
Fix: poll repos only while a scan is active (`scan-status` already polled); otherwise refetch on window focus and after mutations.
Owner: Phase 2 plan (UX debt task).

## UX-4: Scan All button gives no feedback and can be spammed

Where: `Dashboard.tsx` header button - fire-and-forget `api()` call, no pending state, no disabled state while a scan runs.
Why bad: user clicks, nothing visibly happens for a beat; repeated clicks look ignored (queue coalesces silently).
Fix: button shows "Scanning…" and disables while scan state is queued/discovering/sizing; server response already carries the status.
Owner: Phase 2 plan (UX debt task).

## UX-5: First-run state is inconsistent mid-onboarding

Where: `App.tsx` routes on `folders.length === 0`.
Why bad: the moment one folder is added, a refresh lands on the dashboard even though the user never started a scan - onboarding cannot be resumed.
Fix: route to dashboard only when a folder exists AND a scan has ever run (`lastScannedAt` non-null on any folder, or a persisted `onboarded` setting); otherwise return to onboarding with previously added folders listed.
Owner: Phase 2 plan (UX debt task).

## UX-6: No error surfacing outside onboarding

Where: `Dashboard.tsx`, `ScanStrip.tsx` - mutations ignore failures entirely.
Why bad: violates the design rule "failed action → toast, never a silent no-op" (design.md Section 2).
Fix: minimal toast component; every mutation error renders message + server hint.
Owner: Phase 2 plan (UX debt task); reused by every later phase.

## UX-7: Missing repos are shown but unactionable

Where: `Dashboard.tsx` renders a dimmed "missing" row; design.md promises a "Remove from index" affordance.
Why bad: dead rows accumulate with no way to clear them.
Fix: `DELETE /api/repos/:id/index` (removes the DB row only, guarded: refuses when the path still exists) + row action.
Owner: Phase 4 plan (side panel and row actions land there).

## UX-8: Size column shows a permanent ellipsis

Where: `Dashboard.tsx` `fmtSize(null)` → `"…"`; no size pass exists until Phase 3.
Why bad: unexplained "…" forever reads as a bug, not a pending computation.
Fix (interim, Phase 2): render `"—"` with `title="Size is calculated during cleanup scan"`.
Fix (final, Phase 3): shimmer while sizing, real value after.
Owner: Phase 2 interim, Phase 3 final.

## UX-9: No keyboard support

Where: entire web app - no focus-visible styles, no shortcuts, list not traversable.
Why bad: design.md Section 3 commits to a full keyboard path (`/`, arrows, Enter, Esc); currently mouse-only.
Fix: focus ring tokens, `/` focuses search, arrow traversal + Enter opens side panel.
Owner: Phase 4 plan (lands with search + side panel).

## UX-10: Collected metadata is not displayed

Where: `Dashboard.tsx` rows omit `lastModifiedAt` (already in every API response).
Why bad: "which of these is recent" is a core PRD job; data exists, UI hides it.
Fix: relative timestamp column ("2d ago") with absolute ISO in `title`.
Owner: Phase 2 plan (UX debt task).

## UX-11: Cancel button nukes the whole query cache

Where: `ScanStrip.tsx` calls `qc.invalidateQueries()` with no filter.
Why bad: refetches everything, causes visible flicker across the page for a single cancel.
Fix: invalidate only `["scan-status"]` and `["repos"]`.
Owner: Phase 2 plan (UX debt task).

## UX-12: Port conflict crashes with a raw stack trace

Where: `packages/server/src/cli.ts` - `EADDRINUSE` on port 3333 surfaces as an unhandled Fastify error.
Why bad: first-run failure mode with a stack dump instead of guidance.
Fix: catch `EADDRINUSE`, print `Port 3333 is in use. Run: lunor --port <other>` and exit 1.
Owner: Phase 2 plan (UX debt task).

## UX-13: No way to manage scan folders after onboarding

Where: dashboard has no "Add Folder" and no folder list; settings page does not exist until Phase 5.
Why bad: PRD Section 8 requires add/remove/disable at any time; currently impossible without wiping the DB.
Fix: folder management surface (header "Add Folder" opening the UX-1 picker + a folders panel with enable/disable/remove) - pulled forward from Phase 5 settings into Phase 2 alongside the picker.
Owner: Phase 2 plan.

---

## UX-14: No way to add or select multiple scan folders after onboarding (still open)

Where: `FilterBar.tsx` folder `<select>` only lists existing folders read-only ("All folders" + one `<option>` per folder); there is no "Add Folder" control anywhere outside `Onboarding.tsx`, and `Onboarding.tsx` only renders when zero scan folders exist (`App.tsx` / `Dashboard.tsx` / `Cleanup.tsx` gate on `folders.data.length === 0`).
Why bad: this duplicates UX-1/UX-13, which the register already flagged and assigned to "Phase 2 plan" - but the handover notes show Phase 2 server work landed (routes exist: `POST /api/scan-folders`) with no corresponding web surface ever built. The only way to add a second folder today is a raw `POST /api/scan-folders` call - there is no UI path at all.
Fix: same as UX-1/UX-13 - a folder management surface (header "Add Folder" action + list with enable/disable/remove) reachable from Dashboard/Cleanup at any time, not just first run.
Owner: re-owned to Phase 5 Task 2 (Settings page, "Scan Folders" section) since Phase 2-4 shipped without it.

## UX-15: Filter and sort controls use inconsistent, raw enum casing

Where: `FilterBar.tsx` - `FILTERS` chips render the raw kebab-case value (`"recently-opened"`) forced to uppercase via CSS (`text-transform: uppercase`), producing labels like "RECENTLY-OPENED" with the dash intact. The adjacent `SORTS` `<select>` renders the same kind of raw kebab-case value with no transform at all, producing lowercase "recently-modified" right next to uppercase "RECENTLY-MODIFIED" filter chips.
Why bad: two controls sitting inches apart use two different, arbitrary casing conventions for the same kind of data (enum labels), and neither is human-readable copy - both leak the wire-format string straight into the UI.
Fix: introduce a small label map (`{ "recently-opened": "Recently Opened", ... }`) and render human labels in both controls; pick one case convention (Title Case reads best for a `<select>`, chips can stay uppercase-tracked as a deliberate style choice since that matches the section-heading style elsewhere).

## UX-16: Header nav "active" link color is hardcoded per-screen, not computed from route state

Where: `Dashboard.tsx` hardcodes `style={{ color: "var(--accent)" }}` on the "Dashboard" `<Link>` and no style on "Cleanup"; `Cleanup.tsx` does the mirror image. Both happen to look right today because each screen only renders under its own route, but neither uses the router's actual active-match state.
Why bad: fragile - if these two nav links are ever extracted into a shared header component (a natural refactor), the hardcoded color silently becomes wrong/stuck. It is not a currently-visible bug, but it is not really "active-link" logic either, just a coincidence of which screen renders which JSX.
Fix: use TanStack Router's `activeProps` / `useMatch` to compute the accent color from real route state.

## UX-17: Action button labels are abbreviated inconsistently between Side Panel and Repo Card

Where: `SidePanel.tsx` buttons read "Open Code", "Open Terminal", "Open Files"; `RepoCard.tsx` and `RepoList.tsx` render the same three actions as "Code", "Term", "Files" for the same underlying actions (`open-vscode`, `open-terminal`, `open-file-manager`).
Why bad: "Terminal" → "Term" is an inconsistent abbreviation (the other two labels aren't shortened the same way - "Open Code" isn't "Cod", "Open Files" isn't "Fil"), and a user moving between the compact card/list view and the side panel sees two different vocabularies for the same three buttons.
Fix: pick one label set; if card/list truly need the shorter width, abbreviate consistently (e.g. "Code" / "Term" / "Files" everywhere, including the side panel) instead of full words in one place and clipped words in another.

## UX-18: No max-width constraint on the main content column

Where: `Dashboard.tsx` and `Cleanup.tsx` `<main>` has no `max-width`; on wide viewports the search bar, filter chips, and card grid stretch edge-to-edge.
Why bad: long lines and full-bleed controls at desktop widths hurt scanability and look unfinished/dull compared to a constrained, centered content column.
Fix: wrap page content in a `max-w-[1400px] mx-auto` (or similar) container; addressed directly in this pass.

---

## Practices adopted going forward (so this list stops growing)

1. Every mutation gets pending, success, and error UI states before its task is "done" - phase gates check this.
2. Every list/screen ships its empty, loading, and error states in the same task that ships the happy path (design.md Section 2 is the checklist).
3. Data the API already returns is either rendered or consciously excluded in the plan - never silently dropped.
4. Polling always has an off-switch condition.
