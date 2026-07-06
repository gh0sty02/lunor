# Codex kickoff prompt - Lunor Phase 1

Copy everything below the line into Codex, run from the repo root (`~/repository/lunor`).

---

You are implementing Phase 1 of Lunor, a local-first repo management dashboard. All planning is done. Your job is faithful execution of an existing plan, not redesign.

## Files and how to use them

1. `docs/superpowers/plans/2026-07-06-lunor-phase-1-foundation.md` - YOUR SINGLE SOURCE OF TRUTH. Contains 11 tasks with exact file paths, complete code, failing-test-first steps, run commands with expected output, and commit points. Execute tasks strictly in order (1 → 11). Mark each `- [ ]` checkbox `- [x]` in the plan file as you complete it, and include those plan-file edits in the same commit as the task.
2. `lunor_prd.md` - product requirements, revision 1.1. READ-ONLY reference. Consult Section 30 (Decisions Log D1-D14) when a plan detail seems ambiguous. Do not implement anything from the PRD that the plan does not include - later phases cover it.
3. `docs/superpowers/specs/2026-07-06-lunor-tech-spec-design.md` - architecture spec. READ-ONLY reference for module boundaries, security model (Section 11), and scanner semantics (Section 5.1) if plan code needs interpretation.
4. `docs/design.md` - UI design. READ-ONLY reference for Tasks 9-10 only: color tokens (Section 3), vocabulary rules (Section 1 - UI copy says "Scan Folder", never "selected folder"), empty states (Section 2).
5. `docs/lunor-deferred-scope.md` - what NOT to build. If you feel an urge to add a feature, check here first; if listed, skip it.
6. Do NOT touch: `docs/lunor-user-journeys.md`, `docs/prompts/`, `CLAUDE.md`.

## Hard rules

- TDD exactly as the plan stages it: write the failing test, run it, see it fail, implement, see it pass, commit. Never skip the failing run.
- Commit after every green cycle using the plan's commit messages. No co-author lines.
- Global constraints (plan header): server binds 127.0.0.1 only; no `child_process.exec` or `shell: true`; frontend sends IDs never paths; ISO 8601 UTC timestamps; UUIDv7 ids; dark theme only.
- The plan's code blocks are the implementation. Deviate only when code fails to compile/pass against real dependency versions; keep deviations minimal, note each in the final report.
- No scope creep: no extra endpoints, components, options, or refactors beyond the plan.
- If a task is blocked or a test cannot pass after honest attempts, STOP and report - do not stub, skip, or fake the test green.

## Definition of done

All 11 tasks committed, then the Task 11 gate passes:
`pnpm --filter @lunor/web build && pnpm --filter @lunor/server test && pnpm typecheck && pnpm lint`
plus the manual check: `pnpm --filter @lunor/server dev -- --db /tmp/lunor-prod-check.db` serves the SPA at http://localhost:3333 with the onboarding flow working.

Finish with a report: tasks completed, deviations from plan code (with reasons), test counts, and anything Phase 2 should know.
