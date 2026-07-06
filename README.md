# Lunor

Lunor is a local-first dashboard for developers who keep many code repositories on one machine.
It scans folders you choose, indexes local Git repositories, shows their state in a browser UI, and gives you fast actions for opening, annotating, archiving, and cleaning them.

Lunor is designed as a calm developer tool rather than a cloud service.
It runs on your machine, stores its data locally, and only scans folders you explicitly add.

## Status

Lunor is in active early development.
The core local scanning, repo indexing, dashboard, cleanup, and action flows are present, but packaging and distribution are still evolving.

This repository is intended to be open source under the MIT License.

## What Lunor Does

- Finds Git repositories inside user-selected scan folders.
- Shows repo name, path, state, size, dependency size, and activity signals.
- Supports list and grid dashboard views.
- Provides sortable list columns for repo name, repo size, and dependency size.
- Opens repos in VS Code, terminal, or the system file manager through configurable local commands.
- Tracks repo actions and activity locally.
- Lets you pin, archive, annotate, and remove repos from Lunor's index.
- Identifies dependency folders such as `node_modules`, `.venv`, `.next`, `dist`, `build`, `target`, and cache folders.
- Deletes selected dependency folders without deleting source code.
- Shows cleanup candidates based on staleness and dependency weight.

## What Lunor Does Not Do

- It does not scan your whole machine by default.
- It does not upload repository metadata to a remote service.
- It does not delete source code as part of dependency cleanup.
- It does not replace Git, GitHub Desktop, VS Code, or your terminal.
- It does not require an account or cloud sync.

## Safety Model

Lunor separates disk-changing actions from index-only actions.

Cleaning dependencies deletes regenerable folders from disk.
Examples include `node_modules`, `.venv`, `.next`, `dist`, `build`, and `target`.

Archiving a repo only changes its default visibility inside Lunor.
It does not move, modify, or delete the repo on disk.

Removing a repo from the index only removes Lunor's record.
It does not remove the repository directory from disk.

Scanning is limited to folders you add in the app.
If you do not add a folder, Lunor does not discover repos in that folder.

## Screens

- Dashboard: search, filter, sort, inspect, and open repos.
- Repo detail panel: view repo metadata, path, notes, storage, activity, and actions.
- Scan folders menu: add, pause, remove, browse, and rescan indexed roots.
- Cleanup: review stale repos with dependency folders that can be safely regenerated.
- Onboarding: add the first folder to start indexing local repositories.

## Tech Stack

- TypeScript monorepo managed with pnpm workspaces.
- React 19 and Vite for the web UI.
- Tailwind CSS v4 for styling.
- TanStack Router for local routes and search params.
- TanStack Query for API state.
- TanStack Virtual for large repo lists.
- Fastify for the local HTTP server.
- SQLite through `better-sqlite3` and Drizzle ORM for local persistence.
- Vitest for server tests.
- Biome for linting and formatting checks.

## Repository Layout

```txt
packages/
  server/
    src/
      app.ts              Local Fastify app and route registration.
      cli.ts              Local CLI entrypoint.
      db/                 SQLite schema and database bootstrap.
      routes/             HTTP API routes.
      services/           Scanner, disk sizing, launchers, and queue logic.
    test/                 Server and integration tests.
  web/
    src/
      components/         Reusable UI components.
      screens/            Dashboard, cleanup, and onboarding screens.
      api/                Browser API client.
      lib/                Formatting, repo actions, and UI helpers.
  shared/
    src/                  Shared DTOs and validation schemas.
docs/                     Product, design, audit, and implementation notes.
```

## Requirements

- Node.js 22 or newer is recommended.
- pnpm 9 is used by this workspace.
- Git must be available for repository discovery workflows.
- VS Code, a terminal emulator, and a file manager are optional but useful for repo actions.

## Install

```bash
pnpm install
```

## Run In Development

Run the whole app from the repository root:

```bash
pnpm dev
```

This starts the local API server and the Vite web app in parallel.

## Build And Run

Build the web UI and then start the local server:

```bash
pnpm start
```

The server serves `packages/web/dist` when the build output exists.

You can also run the packages separately.

Run the local API server in one terminal:

```bash
pnpm --filter @lunor/server dev -- --no-open
```

Run the Vite web app in another terminal:

```bash
pnpm --filter @lunor/web dev
```

The Vite dev server proxies `/api` requests to `http://127.0.0.1:3333`.

Open the URL printed by Vite.

## Run The Local CLI

The server package exposes the `lunor` CLI entrypoint after it is built for distribution.
During development, use the server dev command:

```bash
pnpm --filter @lunor/server dev
```

By default, the server listens on:

```txt
http://localhost:3333
```

You can change the port:

```bash
pnpm --filter @lunor/server dev -- --port 4000
```

You can change the database path:

```bash
pnpm --filter @lunor/server dev -- --db /tmp/lunor.db
```

You can prevent the browser from opening automatically:

```bash
pnpm --filter @lunor/server dev -- --no-open
```

## Build Only

```bash
pnpm build
```

This currently builds the web UI.

## Test And Check

Run all tests:

```bash
pnpm test
```

Run type checks:

```bash
pnpm typecheck
```

Run lint and formatting checks:

```bash
pnpm lint
```

Run the web production build:

```bash
pnpm --filter @lunor/web build
```

## Data Storage

Lunor stores its SQLite database locally.

On Windows, the default database path is under `%APPDATA%/lunor/lunor.db`.

On Linux, macOS, and WSL-like environments, the default database path is:

```txt
~/.config/lunor/lunor.db
```

You can override the path with `--db`.

## Scan Scope

Lunor only scans folders that you add.
The scanner recursively searches for repositories inside those roots.
It skips common dependency, build, cache, and Git internals folders while discovering repositories.

The default discovery depth is intentionally bounded.
This keeps scans predictable and avoids treating the entire filesystem as a project source.

## Repo Actions

Lunor can open a repository in:

- VS Code.
- A terminal.
- The system file manager.

The app stores action templates locally and chooses defaults based on platform detection.
These commands run on your machine, so review settings before changing templates.

## Cleanup

Cleanup focuses on dependency folders that can be regenerated.
It is intended for reclaiming disk space without deleting source code.

Before deleting, Lunor lists the dependency folders and total space involved.
The delete action targets only the selected dependency folder paths.

## Accessibility And UI Principles

The UI is built for repeated developer use.
It favors dense but readable layouts, stable controls, visible state, and direct actions.

Interactive controls include hover tooltips.
List sorting preserves the virtualized list scroll position so changing columns does not throw the user back to the top.

## Contributing

Issues and pull requests are welcome.

Before opening a pull request, run:

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm --filter @lunor/web build
```

Keep changes focused.
Avoid speculative abstractions.
Preserve local-first behavior and keep disk-affecting actions explicit.

## License

Lunor is licensed under the MIT License.
See [LICENSE](LICENSE).
