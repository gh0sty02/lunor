# Scan Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add incremental scan caching, POSIX `du` sizing, scan instrumentation, WSL warnings, and the repo-drawer backdrop.

**Architecture:** Extend the shared scan-status contract and SQLite schema with timing/cache metadata. Keep `ScanQueue` as the coordinator, isolate filesystem strategy and parsing in `disk.ts`, and use the existing React Query scan status for UI warnings.

**Tech Stack:** TypeScript, Fastify, Drizzle/better-sqlite3, Node fs/promises, child-process spawn, React, plain CSS, Vitest.

## Global Constraints

- No new required native dependencies.
- Preserve `discovering`, `sizing`, `done`, `cancelled`, and `failed` scan states.
- Keep the TypeScript sizing walk as the fallback when `du` is unavailable or fails.
- Cache reuse requires unchanged repo/dependency root mtimes and supported lockfile mtimes.
- Full scan target is <= 6 seconds warm; unchanged rescan target is <= 2 seconds on the measured machine.

---

### Task 1: Testable sizing primitives

**Files:**
- Modify: `packages/server/src/services/disk.ts`
- Create: `packages/server/src/services/disk.test.ts`
- Modify: `packages/server/src/services/platform.ts`

**Interfaces:** `parseDuOutput(output, mac)` returns parsed byte totals; `getSizingStrategy()` returns `du` or `walk`; `readMtime(path)` returns a nullable millisecond timestamp.

- [ ] Add failing tests for GNU/macOS `du` parsing and missing-path handling.
- [ ] Run focused tests and observe the expected failures.
- [ ] Implement parser, one-time `du` availability detection, and POSIX subprocess sizing with TypeScript fallback.
- [ ] Run focused tests and confirm they pass.
- [ ] Commit `perf: add du sizing fast path`.

### Task 2: Database cache metadata and migrations

**Files:**
- Modify: `packages/server/src/db/schema.ts`
- Modify: `packages/server/src/db/index.ts`
- Modify: `packages/shared/src/index.ts`
- Modify: `packages/server/src/services/scan-queue.ts`

**Interfaces:** Repo rows expose `rootMtimeMs`, `lockfileMtimeMs`, and `sizedAt`; dependency rows expose `rootMtimeMs`. Existing databases are upgraded with idempotent `ALTER TABLE` statements.

- [ ] Add failing tests for cache reuse decisions and schema initialization on a fresh database.
- [ ] Run focused tests and observe failures.
- [ ] Add columns/migration, cache decision helpers, dependency-root mtime reuse, and repo-root/lockfile reuse.
- [ ] Run focused tests and confirm unchanged repos skip sizing while changed mtimes trigger sizing.
- [ ] Commit `perf: cache scan sizing results`.

### Task 3: Scan instrumentation and transaction efficiency

**Files:**
- Modify: `packages/shared/src/index.ts`
- Modify: `packages/server/src/services/scan-queue.ts`
- Modify: `packages/server/src/services/scanner.ts`
- Modify: `packages/server/src/services/platform.ts`
- Modify: `packages/web/src/components/ScanStrip.tsx`

**Interfaces:** Scan status includes phase durations, total elapsed time, per-repo sizing durations, and warnings. WSL `/mnt/` scans add a clear warning.

- [ ] Add tests for WSL path warning and status defaults.
- [ ] Implement phase timers, per-repo info logs, transaction-wrapped discovery writes, and warning propagation.
- [ ] Show timing/warning text in the existing scan strip without changing scan states.
- [ ] Commit `perf: instrument scan phases`.

### Task 4: Drawer backdrop

**Files:**
- Modify: `packages/web/src/components/SidePanel.tsx`
- Modify: `packages/web/src/index.css`

**Interfaces:** SidePanel retains existing callbacks and repo data, adds a fixed backdrop, dialog semantics, focus trap, scroll lock, and backdrop-close behavior.

- [ ] Implement backdrop and focus-trap behavior.
- [ ] Add dim/blur/fade/drawer z-index tokens and reduced-motion rules.
- [ ] Run web typecheck and lint.
- [ ] Commit `fix: add repo drawer backdrop`.

### Task 5: Benchmarks and full verification

**Files:**
- Create: `docs/superpowers/benchmarks/2026-07-13-scan-performance.md`

- [ ] Record baseline and post-change scan timings from the available local data set.
- [ ] Spot-check three repo totals and dependency totals against `du` within 1%.
- [ ] Run `pnpm typecheck`, `pnpm test`, and `pnpm lint` or record environment blockers with exact output.
- [ ] Verify cancellation, unchanged rescan reuse, changed-repo rescan, WSL warning, and drawer backdrop behavior.
