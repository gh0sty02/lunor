# Lunor UX audit

Date: 2026-07-06.
Scope: dashboard, cleanup, repo cards/list, scan-folder management, selected repo activity panel, and shared form controls.
Method: code audit against the local UI implementation, the `impeccable audit` rubric, and the Vercel Web Interface Guidelines.

## Audit score

| # | Dimension | Score | Key finding |
|---|---:|---:|---|
| 1 | Accessibility | 2/4 | Interactive cards and row actions rely on hover and `role="button"` fallbacks instead of clear semantic controls. |
| 2 | Performance | 3/4 | Main repo list is virtualized, but dashboard preview strips render scrollable card rows and stale sections do not refetch after actions. |
| 3 | Responsive design | 2/4 | Horizontal preview strips create x-axis scrollbars and card widths are fixed at 320px. |
| 4 | Theming | 2/4 | Tokens exist, but form controls and native selects are thin wrappers around browser defaults. |
| 5 | Anti-patterns | 2/4 | The UI is functional, but the current card grid reads generic and hides actions until hover. |
| **Total** |  | **11/20** | **Acceptable, but needs focused UX polish before it feels production-grade.** |

## Anti-pattern verdict

This does not look broken, but parts of it still look generated rather than deliberately designed.
The strongest tells are uniform bordered cards, repeated tiny controls, hidden hover-only actions, generic dark surfaces, and horizontal card strips used as a default preview pattern.

## Executive summary

The most important issues are:

- Folder adding is path-entry only; there is no directory picker flow.
- Repo activity is recorded on the server after open actions, but the selected repo event query is not invalidated or refreshed immediately.
- Dashboard preview sections use horizontal overflow and fixed-width cards, creating visible scrollbars.
- Repo card actions are hidden until hover, so discoverability is poor and touch users miss actions entirely.
- Inputs and selects are technically styled, but the visual language is too close to browser defaults and not consistent with a high-quality tool UI.

## Detailed findings

### P1 - Add folder does not open a directory picker

Location: `packages/web/src/components/FolderManager.tsx:120`, `packages/web/src/components/FolderManager.tsx:136`, `packages/server/src/routes/scan-folders.ts:36`.
Category: Interaction / Platform integration.
Impact: Users must manually type or paste an absolute path.
This is brittle for a local desktop utility, especially on Windows/WSL paths.
Recommendation: Add a server or desktop bridge endpoint that opens a native directory picker, returns the selected path, validates it, then submits it to `/api/scan-folders`.
Keep manual path entry as an advanced fallback.
Suggested command: `$impeccable craft directory picker add-folder flow`.

### P1 - Activity panel does not update immediately after repo actions

Location: `packages/server/src/routes/actions.ts:54`, `packages/web/src/components/RepoCard.tsx:160`, `packages/web/src/components/RepoList.tsx:169`, `packages/web/src/components/SidePanel.tsx:69`.
Category: State / Feedback.
Impact: Opening terminal, editor, or file manager records a server event, but the open SidePanel event query does not refresh until another render/refetch path happens.
This makes the Activity section feel unreliable.
Recommendation: Move repo open actions into a shared `useRepoAction` hook that invalidates `["repo-events", repoId]`, all `["repos"]` queries, and relevant dashboard sections on success.
If activity should feel live, add a short `refetchInterval` while the SidePanel is open or add server-sent events later.
Suggested command: `$impeccable harden repo action state refresh`.

### P1 - Dashboard preview rows create unwanted horizontal scroll

Location: `packages/web/src/screens/Dashboard.tsx:264`.
Category: Responsive / Layout.
Impact: Recently modified, recently opened, pinned, and cleanup preview rows use `overflow-x-auto`.
This produces x-axis scrollbars and makes the dashboard feel less clean.
Recommendation: Replace preview strips with a no-scroll layout: show top 4 in a responsive grid or compact list, then provide a "View all" / "Show more" affordance that navigates to the filtered All repos view or cleanup page.
Suggested command: `$impeccable layout dashboard preview sections`.

### P1 - Cleanup candidates need a top-four preview plus explicit "show more"

Location: `packages/web/src/screens/Dashboard.tsx:174`, `packages/web/src/screens/Cleanup.tsx:91`.
Category: Navigation / Information architecture.
Impact: Cleanup candidates either appear as another dashboard preview strip or as an all-candidate horizontal row on the cleanup page.
There is no clear dashboard-to-cleanup escalation.
Recommendation: On the dashboard, show only the top 4 cleanup candidates plus a card/button like "Review all cleanup candidates" that routes to `/cleanup`.
On `/cleanup`, use a full-width list/grid without horizontal overflow.
Suggested command: `$impeccable shape cleanup preview and review flow`.

### P1 - Repo card actions are hidden until hover

Location: `packages/web/src/components/RepoCard.tsx:156`, `packages/web/src/components/RepoList.tsx:165`.
Category: Accessibility / Discoverability.
Impact: Users cannot see that Code, Terminal, Files, and Copy actions exist until hover.
Touch users may never discover them.
Recommendation: Keep primary actions visible, or expose one persistent compact action rail/menu.
Use hover only for secondary emphasis, not for existence.
Suggested command: `$impeccable polish repo card actions`.

### P2 - All repos grid has weak rhythm and inefficient card density

Location: `packages/web/src/screens/Dashboard.tsx:212`, `packages/web/src/components/RepoCard.tsx:72`.
Category: Layout / Visual hierarchy.
Impact: The grid uses `gap-4` and fixed `w-[320px]` cards.
Combined with internal card spacing and hidden action rows, this leaves noticeable dead space and awkward gutters.
Recommendation: Let cards fill grid tracks with `w-full`, reduce vertical rhythm, use stable action space, and consider a denser card/list hybrid for local repo management.
Suggested command: `$impeccable layout all repos card grid`.

### P2 - Form controls and select controls feel default

Location: `packages/web/src/components/FilterBar.tsx:182`, `packages/web/src/components/FilterBar.tsx:206`, `packages/web/src/components/FolderManager.tsx:136`, `packages/web/src/screens/Onboarding.tsx:58`, `packages/web/src/index.css:40`.
Category: Theming / Forms.
Impact: Inputs and native selects have token colors but not a strong component system.
The select lacks a custom indicator treatment, focus states are only border-color changes, and density varies across surfaces.
Recommendation: Create shared `TextInput`, `Select`, `Button`, and `Field` primitives with consistent height, focus-visible ring, disabled/error states, helper text, and optional leading/trailing icons.
Suggested command: `$impeccable extract form controls`.

### P2 - Native select needs explicit dark-mode treatment

Location: `packages/web/src/components/FilterBar.tsx:206`, `packages/web/src/index.css:6`.
Category: Theming / Browser compatibility.
Impact: Native selects can render inconsistently across Windows dark mode, Chromium, and WebKit unless `color-scheme`, `background-color`, and `color` are handled consistently.
Recommendation: Add `color-scheme: dark` and explicit select option styling, or replace sort with a custom popover/menu that matches the existing folder multi-select.
Suggested command: `$impeccable harden native form theming`.

### P2 - Preview limit behavior is inconsistent with user expectation

Location: `packages/web/src/screens/Dashboard.tsx:12`, `packages/web/src/screens/Dashboard.tsx:264`.
Category: Content strategy / Navigation.
Impact: `PREVIEW_LIMIT` is 6, but the intended UX is top 4 plus an obvious way to continue.
The section currently shows a count, not an action.
Recommendation: Change preview contract to "top 4 + action card".
For recently modified/opened, action should apply the matching filter in All repos.
For cleanup, action should navigate to `/cleanup`.
Suggested command: `$impeccable clarify dashboard preview copy`.

### P2 - Repo card uses non-semantic interactive wrapper

Location: `packages/web/src/components/RepoCard.tsx:68`.
Category: Accessibility.
Impact: `role="button"` is used because nested buttons make a real button invalid.
This works partially but is less robust than separating the card body action from secondary action buttons.
Recommendation: Make the card container non-interactive.
Use a visible "Details" button or a stretched link pattern that does not contain nested interactive controls.
Suggested command: `$impeccable harden repo card accessibility`.

### P3 - Visual system is too uniform for repeated cards

Location: `packages/web/src/components/RepoCard.tsx:72`, `packages/web/src/screens/Cleanup.tsx:132`.
Category: Anti-pattern / Visual design.
Impact: Most surfaces use the same border, radius, surface, and small type treatment.
The interface is calm but lacks enough hierarchy to guide scanning.
Recommendation: Introduce stronger typographic hierarchy, persistent state badges, quieter metadata rows, and differentiated summary/preview/list treatments.
Suggested command: `$impeccable bolder dashboard information hierarchy`.

### P3 - Loading labels should use ellipsis consistently

Location: `packages/web/src/screens/Onboarding.tsx:84`, `packages/web/src/components/DeleteDepsDialog.tsx:116`.
Category: Copy / Typography.
Impact: Loading labels like "Scanning" and "Deleting" read like static verbs.
Recommendation: Use "Scanning..." / "Deleting..." or the project-preferred ellipsis character consistently.
Suggested command: `$impeccable clarify loading copy`.

## Patterns and systemic issues

- Action mutations are duplicated across `RepoCard`, `RepoList`, and `SidePanel`.
This is the root of inconsistent invalidation and real-time feedback.
- The app has token colors, but not reusable UI primitives.
This is why inputs, selects, buttons, and cards feel individually styled rather than designed as a system.
- Horizontal scrolling is being used as the default way to handle previews.
For this product, previews should be editorially constrained, not scrollable carousels.
- Hover is being used to reveal existence of actions.
Hover can enhance controls, but it should not be required for discovery.

## Positive findings

- Main repo list uses virtualization, which is the right direction for large local repo sets.
- Query keys already distinguish repo lists, sections, folder lists, and repo events.
This makes the activity refresh issue straightforward to fix.
- The current design has a coherent dark token base and avoids the worst decorative patterns.
- Reduced-motion handling exists globally in `packages/web/src/index.css`.

## Recommended action order

1. `$impeccable harden repo action state refresh` - fix activity freshness and centralize repo action mutations.
2. `$impeccable craft directory picker add-folder flow` - make folder selection native and remove path-entry friction.
3. `$impeccable layout dashboard preview sections` - remove horizontal scrollbars and add top-four preview behavior.
4. `$impeccable polish repo card actions` - make card actions visible and improve grid density.
5. `$impeccable extract form controls` - create shared input/select/button/field primitives.
6. `$impeccable polish` - final integrated pass after fixes.

## Questions and references

No question blocks the audit.
Useful references before the visual redesign pass:

- One or two product UIs whose density feels right for repo management.
- A preference for card-first, list-first, or hybrid repo browsing.
- Whether "Add folder" can use a backend/native dialog bridge in this app shell, or whether it must stay browser-only.
