# Local development

You need [mise](https://mise.jdx.dev), which installs the pinned Bun, or that version of Bun
from anywhere else. No Node, no Docker, no accounts.

```sh
mise install              # Bun, at the version in mise.toml
bun install               # every workspace, and the git hooks
cp .env.example .env      # optional: every variable has a default
bun run dev               # http://localhost:5173
```

`curl -s http://localhost:5173/api/health` answers `{"status":"ok"}`.

Every command runs from the root of the repository.

## Environment

One `.env` at the root serves development, the build and `bun run start`. Git ignores it.

| Variable                      | What it does                                                                  |
| ----------------------------- | ----------------------------------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Where to send traces. Empty sends none                                        |
| `HEALTH_URLS`                 | Addresses `/api/health` must reach, comma-separated. Empty checks the process |
| `ORIGIN`                      | The address of the built server, `http://localhost:3000`. `dev` ignores it    |

To add one, declare it with a schema in `apps/web/src/env.ts`, add it to `.env.example`
without a real value, and read it from `$app/env/private` in `container.ts`. A variable a
browser may see is declared `public: true` and read from `$app/env/public`.

`ORIGIN`, `HOST`, `PORT` and the others of the server itself belong to the adapter: see
[deploy](deploy.md).

## Commands

| Command                    | What it does                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------- |
| `bun run dev`              | Vite's development server                                                                 |
| `bun run build`            | The production server, in `apps/web/build`                                                |
| `bun run start`            | Runs that build, on port 3000                                                             |
| `bun run format`           | Formats everything                                                                        |
| `bun run lint`             | Formatting, oxlint with types, the Svelte template rules                                  |
| `bun run typecheck`        | `bun check`, then `svelte-check` in the app                                               |
| `bun run test`             | Every spec. One file: `bunx --bun vitest run <file>`                                      |
| `bun run test:e2e`         | Playwright on the built app. Port 4273                                                    |
| `bun run test:mutation`    | Breaks changed lines of core on purpose, to see whether a spec notices                    |
| `bun run check:invariants` | The rules of the repository, in `scripts/rules.ts`                                        |
| `bun run check:deps`       | Versions across workspaces, and who may import whom                                       |
| `bun run check:unused`     | Files, exports and dependencies nobody uses                                               |
| `bun run check:dupes`      | Code that is there twice                                                                  |
| `bun run check:secrets`    | Credentials in tracked files                                                              |
| `bun run catalog`          | Rewrites the catalog in `AGENTS.md` after you change an export                            |
| `bun run feature:new`      | And `usecase:new`, `adapter:new`, `route:new`: see [adding a feature](adding-features.md) |

The heavy ones wait for each other through `scripts/gate-lock.ts`, so two terminals or several
agents do not fill the memory. A command that seems to hang at the start is waiting its turn.

## Hooks

`bun install` installs them with lefthook. Committing formats and checks the staged files and
reads the message, in seconds. Pushing runs the type checker, the specs your changes reach, and
the checks above except the browser. CI runs everything.

## When something is wrong

- **The browser tests find no browser**: `cd apps/web && bunx --bun playwright install chromium`.
- **A tool asks for Node**: it was started without `--bun`. Use the script, or
  `bunx --bun <tool>`.
- **Types of `$app/env/private` or `./$types` are missing**: `bun run typecheck` generates
  them.
- **`check:invariants` says the catalog is stale**: `bun run catalog`, then commit `AGENTS.md`.
- **A form answers 403 on the built server**: `ORIGIN` is not the address in the browser.
