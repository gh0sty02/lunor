# Lunor Phase 3-4 Handover

Date: 2026-07-06.

This document is a pause-point handover only.
It has not been committed and should not be included automatically in any future commit.

## Phase In Progress

Phase 4 web implementation is currently in progress.
Phase 3 server implementation is effectively complete in the working tree.
Phase 4 server implementation is effectively complete in the working tree.

## Current Progress

### Server status

The Phase 2 server work that was already started is present in the worktree.
That includes platform detection, settings routes, settings-backed scan depth and ignored folders, launcher parsing, repo action guards, and open action routes.

Phase 3 server work is implemented in the worktree.
That includes `disk.ts`, `classification.ts`, the sizing pass in `scan-queue.ts`, cleanup routes, cleanup shared contracts, and cleanup tests.

Phase 4 server work is implemented in the worktree.
That includes repo PATCH for note/pin/archive, FTS-backed repo query handling, repo index removal, repo events endpoint, additional shared contracts, and tests for patch/query behavior.

### Server verification status

Targeted Phase 2-4 server tests passed before pausing.
The following targeted server areas were green together: `disk`, `classification`, `cleanup`, `repo-patch`, `repo-query`, `scans`, `actions`, `settings`, `launcher`, and `platform`.

`pnpm --filter @lunor/server typecheck` passed at the pause point.
`pnpm --filter @lunor/shared typecheck` passed at the pause point.

The full server suite was not rerun after the latest web edits because the pause request interrupted that flow.
Historically, the only known full-suite failure was the existing sandbox-only `smoke.test.ts` bind error on `127.0.0.1`.

### Web status

Phase 3-4 web work has been started but not verified.
The worktree currently includes new router dependencies in `packages/web/package.json`.
The worktree currently includes a TanStack Router setup in `packages/web/src/main.tsx`.
The worktree currently includes a new cleanup screen, toaster, delete-deps dialog, filter bar, repo card, repo list, side panel, formatting helpers, and a rewritten dashboard.

This web work is only partially verified.
It has not yet been through `pnpm --filter @lunor/web typecheck`, `pnpm --filter @lunor/web build`, or `pnpm lint` after the new files were added.
It has also not been manually exercised in the browser.

## Remaining Work

### Immediate verification work

Run `pnpm --filter @lunor/web typecheck`.
Run `pnpm --filter @lunor/web build`.
Run `pnpm lint`.
Fix whatever TypeScript, router, React, or Biome issues come out of those runs.

### Likely web follow-up work

Validate that the new router search params work correctly on `/` and `/cleanup`.
Validate that the new dashboard search, filter, sort, folder select, and `repo` side-panel query param round-trip correctly on refresh.
Validate that the side panel can open from both dashboard and cleanup flows.
Validate that the delete-deps dialog works from both cleanup and side-panel flows.
Validate that the new virtualization code behaves correctly with keyboard selection and opening.

### Phase 4 feature gaps or risk areas to check carefully

Confirm that the side panel note editor saves on blur and refreshes all affected repo queries correctly.
Confirm that archive and remove-from-index actions behave correctly in the side panel and the list.
Confirm that the dashboard sections hide when empty and do not duplicate stale cache state.
Confirm that the cleanup route can still open the side panel for a repo not present in the main dashboard query.
Confirm that `Link` search objects in the new TanStack Router setup satisfy route validation and do not cause type or runtime issues.

### Features that are still incomplete relative to the phase plans

The Phase 3 and Phase 4 plan items are not fully closed because browser verification has not happened yet.
The current web implementation is functional scaffolding and likely needs iteration after the first build/typecheck run.
Phase 4 UX details such as polished optimistic rollback behavior, final keyboard handling edge cases, and final visual refinements may still need adjustment.
There is no indication yet that `docs/lunor-ux-debt.md` has been updated for shipped items.

## Suggested Resume Order

1. Start with `pnpm --filter @lunor/web typecheck`.
2. Then run `pnpm --filter @lunor/web build`.
3. Then run `pnpm lint`.
4. Fix web compile and lint issues before changing behavior again.
5. After the build is green, manually exercise Dashboard and Cleanup.
6. Only after manual verification, decide whether any remaining plan gaps need code changes.

## Files Already Changed In The Worktree

### Server and shared

`packages/server/package.json`
`packages/server/src/app.ts`
`packages/server/src/db/index.ts`
`packages/server/src/routes/repos.ts`
`packages/server/src/routes/actions.ts`
`packages/server/src/routes/cleanup.ts`
`packages/server/src/routes/settings.ts`
`packages/server/src/services/classification.ts`
`packages/server/src/services/disk.ts`
`packages/server/src/services/guard.ts`
`packages/server/src/services/launcher.ts`
`packages/server/src/services/platform.ts`
`packages/server/src/services/scan-queue.ts`
`packages/server/test/actions.test.ts`
`packages/server/test/classification.test.ts`
`packages/server/test/cleanup.test.ts`
`packages/server/test/disk.test.ts`
`packages/server/test/launcher.test.ts`
`packages/server/test/platform.test.ts`
`packages/server/test/repo-patch.test.ts`
`packages/server/test/repo-query.test.ts`
`packages/server/test/scans.test.ts`
`packages/server/test/settings.test.ts`
`packages/shared/src/index.ts`

### Web

`packages/web/package.json`
`packages/web/src/index.css`
`packages/web/src/main.tsx`
`packages/web/src/App.tsx`
`packages/web/src/screens/Dashboard.tsx`
`packages/web/src/screens/Cleanup.tsx`
`packages/web/src/components/DeleteDepsDialog.tsx`
`packages/web/src/components/FilterBar.tsx`
`packages/web/src/components/RepoCard.tsx`
`packages/web/src/components/RepoList.tsx`
`packages/web/src/components/SidePanel.tsx`
`packages/web/src/components/Toaster.tsx`
`packages/web/src/lib/format.ts`

### Lockfile

`pnpm-lock.yaml`

## Summary

If work resumes, treat the server as feature-complete but re-run the full server test suite once the web pass is stable.
Treat the web as mid-implementation and unverified.
The safest next action is to stabilize the web build before making any more behavioral changes.
