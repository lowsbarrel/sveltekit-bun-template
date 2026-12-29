# 0002 Bun only

Status: accepted

## Context

A SvelteKit repository usually needs a runtime, a package manager, a formatter, a type
checker, a script runner and a server adapter from different places, each with its own
version and its own configuration. The code then runs on one runtime in development, another
in CI and a third in production, and the differences show up last.

## Decision

- **Bun is the only runtime**: development, scripts, tests, CI and production. Node is not a
  prerequisite and nothing may assume it.
- **One version, pinned**: `mise.toml` for machines, `packageManager` in `package.json` for
  CI, a digest in `deploy/Dockerfile` for production. They change together.
- **Bun's own tools come first**: `bun install` (one `bun.lock`), `bun fmt`, `bun check`,
  `bun run --filter`. Tools from `node_modules` run as `bunx --bun <tool>`, because their
  first line would otherwise ask for Node.
- **The server is `@sveltejs/adapter-bun`**, which serves with `Bun.serve`. It needs Bun
  1.4 or newer, and the build itself has to run on Bun.
- **Checks and generators are TypeScript run by Bun**, so they are typed and tested like the
  rest.

## Consequences

- One install, one lockfile, one set of behaviours to know.
- A package that depends on Node internals Bun does not have cannot be used. Find out by
  running it on Bun before you build on it.
- Hosts that only run Node are out. A container, a virtual machine or a compiled executable
  all work: see [deploy](../guides/deploy.md).
- The `typescript` package stays as a development dependency, because the check scripts use its
  compiler API and TypeScript 7 has none yet.
- Types in Svelte files and the type-aware rules of oxlint are checked by `tsrs`, a native port
  of TypeScript 7, which needs a fraction of the CPU and memory. `svelte-check-native` finds it
  through `TSGO_BIN`, never `SVN_ENGINE`: that mode blanks a declaration in `node_modules/svelte`
  that `bun check` and oxlint need. A file path in `types` of a tsconfig stops the whole check:
  put it in `include`.
- Leaving Bun means changing the adapter, the scripts and CI. `packages/core` would not
  change: it imports nothing from Bun.
