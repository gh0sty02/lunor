# Lunor UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the three web screens to match `ui-redesign-mock.html` without functional regressions.

**Architecture:** Reuse current React screens, API client, action hooks, and dialogs. Consolidate visual presentation in shared components and `index.css`, with data shaping kept in screen/component boundaries.

**Tech Stack:** React 19, TypeScript, Vite, TanStack Router/Query, lucide-react, plain CSS, Vitest.

## Global Constraints

- Preserve all existing scan, search, filter, sort, pin, notes, archive, remove-from-index, open, and cleanup flows.
- Never render the string `unknown`.
- Use existing design token names and provide visible `2px --accent` focus outlines.
- Honor `prefers-reduced-motion: reduce`.
- Keep destructive cleanup actions ghost-styled until hover/confirmation.

---

### Task 1: Dashboard dense list

**Files:**
- Modify: `packages/web/src/screens/Dashboard.tsx`
- Modify: `packages/web/src/components/AppHeader.tsx`
- Modify: `packages/web/src/components/FilterBar.tsx`
- Modify: `packages/web/src/components/RepoList.tsx`
- Modify: `packages/web/src/components/RepoCard.tsx`
- Modify: `packages/web/src/index.css`

**Interfaces:** Preserve existing repo action callbacks and filter/sort/search state; RepoList renders one dense list and RepoCard renders one 44px row.

- [ ] Write or update focused tests for any new pure formatting/data helpers.
- [ ] Run the focused web tests and confirm failures before implementation.
- [ ] Implement shared header, compact toolbar, pinned strip, dense rows, accessible hover actions, and responsive collapse.
- [ ] Run typecheck and focused tests.

### Task 2: Cleanup ranked rows

**Files:**
- Modify: `packages/web/src/screens/Cleanup.tsx`
- Modify: `packages/web/src/index.css`
- Test: `packages/web/src/lib/cleanupStats.test.ts`

**Interfaces:** Keep existing cleanup candidate data and confirmation dialog; each row passes exact dependency folders into the existing clean flow.

- [ ] Add failing assertions for stat-strip totals and candidate ranking/labels.
- [ ] Run focused tests to verify the new assertions fail for the old presentation/data shape.
- [ ] Implement stat strip, ranked rows, proportional bars, ghost clean buttons, and exact-folder confirmation handoff.
- [ ] Run focused tests and typecheck.

### Task 3: Landing redesign

**Files:**
- Modify: `packages/web/src/screens/Landing.tsx`
- Modify: `packages/web/src/index.css`

**Interfaces:** Landing remains a standalone route with links to product routes and repository preview data local to the component.

- [ ] Implement the compact nav, balanced hero, dense product frame, stacked feature panel, install terminal, and slim footer.
- [ ] Remove uppercase eyebrow and hosting/meta copy.
- [ ] Run typecheck and web tests.

### Task 4: Reliability and URL behavior

**Files:**
- Modify: `packages/web/src/App.tsx`
- Modify: `packages/web/src/api/client.ts`
- Modify: `packages/web/src/screens/Dashboard.tsx`
- Modify: `packages/web/src/index.css`

**Interfaces:** Preserve query-state semantics while omitting default query parameters; server errors expose retry behavior without changing API contracts.

- [ ] Add a failing test for default query serialization if the existing router/state helper is testable.
- [ ] Run it red, then implement non-default-only serialization and centered server error panel with retry.
- [ ] Remove causes of dashboard-load console errors without hiding real errors.
- [ ] Run the complete automated suite.

### Task 5: Verification

**Files:**
- No source changes expected unless verification finds a regression.

- [ ] Run `pnpm typecheck`.
- [ ] Run `pnpm test`.
- [ ] Run `pnpm lint`.
- [ ] Run the dev server and inspect Dashboard, Cleanup, Landing at 1440x900 and around 800px against the mock.
- [ ] Exercise search, filters, sort, pin, scan, open actions, notes, archive, remove-from-index, and clean confirmation flows.
