# Scan Improvements Design

## Goal

Make rescans incremental and cold sizing faster while adding a dimmed, accessible detail-drawer backdrop.

## Architecture

- Persist repo-root and lockfile mtimes on `repos`, and dependency-root mtimes on `dependency_folders`.
- Use `du` on POSIX systems for sizing repo roots and dependency folders in parallel; retain the current TypeScript walker as the fallback.
- Keep scan orchestration and UI states unchanged, while extending status with elapsed timings and WSL-mounted-path warnings.
- Add schema migrations for existing SQLite databases and transaction-wrap discovery writes per scan folder.

## Constraints

- No required native dependency; `pnpm install && pnpm start` remains sufficient.
- Cancel works during discovery and sizing.
- Cache reuse is only valid when root mtimes and supported lockfile mtimes are unchanged.
- Backdrop is dim-first, accessible, scroll-locking, and below the drawer.
