# Lunor UI Redesign Design

## Goal

Make the Dashboard, Cleanup, and Landing screens visually match `ui-redesign-mock.html` while preserving all existing repository actions and scan/cleanup flows.

## Design

- Keep the existing dark token system and Inter typography, changing only values that differ from the mock.
- Use one compact shared application header for Dashboard and Cleanup.
- Make Dashboard list-first: compact toolbar, pinned strip, then one dense repository list with hover actions.
- Make Cleanup comparison-first: compact stat strip and ranked cleanup rows with quiet destructive actions.
- Make Landing product-first: compact marketing nav, two-column hero with dense repository preview, stacked feature panel, install terminal, and slim footer.
- Keep paths, sizes, branches, and relative times monospace; keep state understandable with dot plus accessible text/label.
- Preserve current API handlers and dialogs; only change presentation and data shaping where needed.

## Constraints

- No server changes unless an existing UI requirement cannot be met with current fields.
- Never render `unknown`.
- Keep keyboard focus, reduced motion, responsive layout, and WCAG AA contrast requirements.
- Verify typecheck, tests, lint, and browser layouts before completion.

## Self-review

- Dashboard, Cleanup, Landing, server error, URL serialization, accessibility, and responsive requirements are all covered by the implementation plan.
- The design does not introduce new token naming or decorative patterns banned by the prompt.
- Existing actions remain behind the current hooks and dialogs.
