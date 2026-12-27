# Adding a package or an app

Most new code is a feature or an adapter, not a package
([adding features](adding-features.md)). Add a package when something has its own
dependencies that others must not see, or when a second app needs what the first one has.

## Any package

1. Create `packages/<name>/package.json`:

   ```json
   {
   	"name": "@template/<name>",
   	"private": true,
   	"version": "0.0.0",
   	"type": "module",
   	"exports": { "./*": "./src/*.ts" }
   }
   ```

   `exports` maps to real files. There is no `index.ts`.

2. Declare it where it is imported, as `"@template/<name>": "workspace:*"`, and run
   `bun install`.
3. Decide who may import it and what it may import, and write that in
   `.dependency-cruiser.ts` with a case in `scripts/dependency-rules.spec.ts`. Core refuses
   it already.
4. Add its row to the tables in `AGENTS.md` and in the
   [overview](../architecture/overview.md), then run `bun run catalog`.

## A database: `packages/db`

The package implements ports, like any adapter. It is separate because its schema,
migrations and test setup are a world of their own.

```
packages/db/
  src/schema/<feature>.ts         tables
  src/repositories/<feature>.ts   the port of the feature, rows mapped to domain types
  src/client.ts                   opens the connection from a URL it is given
  migrations/                     generated, committed, never edited by hand
```

- The port comes first, in `packages/core/src/<feature>/ports.ts`, in the words of the
  feature: `list(cursor, limit)`, not `query(sql)`. The repository returns domain types, so a
  column can change without the use case noticing.
- Open the client in `container.ts` with a URL declared in `src/env.ts`. Close it in
  `hooks.server.ts` where `sveltekit:shutdown` is handled, before the process exits. The
  server emits that event once requests have drained.
- A row the caller named and that is missing is `AppError('not_found')`. A unique violation
  is a `FieldError` with `taken`, or a `conflict`.
- Several writes that belong together are one method of the port, in one transaction.
- Every list has a limit and a cursor.
- Specs of repositories run on the real engine with an empty database for each file. Specs
  of use cases keep using `testing.ts`.
- A migration runs while the previous version is still serving: add first, remove in a later
  release.
- Add a probe for it to the `health` ports in `container.ts`.

Bun has SQLite (`bun:sqlite`) and a client for Postgres and MySQL (`Bun.sql`) built in: try
them before you add a driver.

## A worker: `apps/worker`

Jobs, schedules and queues that must not live in the process that answers requests.

- `apps/worker/src/env.ts` parses the environment, the only file that may read `process.env`.
  `src/lib/server/container.ts` builds the ports. `src/main.ts` starts the loop and calls use
  cases.
- `only-container-and-hooks-see-adapters` in `.dependency-cruiser.ts` lets two files of an app
  import adapters. Add `main.ts` to it, because it installs tracing as the hooks do.
- Move the wiring both apps need into a function of `packages/adapters` only when the second
  copy exists.
- Start with `installTracing('worker', ...)`, so its lines and spans have their own service
  name, and wrap each job in `withSpan`.
- A job may run twice. Make it idempotent, give it a deadline and log its failure once.
- Stop on `SIGTERM`: take no new work, finish what is running, exit.
- Core asks for a job through a port (`jobs.enqueue(...)`), so the use case does not know
  which queue there is.

## A second web app

Copy the shape of `apps/web`, not its content: `package.json`, `tsconfig.json`,
`vite.config.ts`, `src/env.ts`, `src/hooks.server.ts`, `src/lib/server/container.ts`. The
shared SvelteKit options come from `packages/ui/src/kit/vite.ts`.

- It gets its own container and its own environment. Two apps never import each other.
- What both show moves to `packages/ui`. What both decide is already in core.
- Add it to the root scripts, its `vitest.config.ts` to the projects of the root one, and its
  image to `deploy/`.
- The checks find `apps/*` by themselves: `handle-error` and the Svelte rules apply at once.
