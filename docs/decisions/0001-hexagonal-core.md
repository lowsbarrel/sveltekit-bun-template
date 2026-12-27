# 0001 Hexagonal core

Status: accepted

## Context

In a SvelteKit app the easy place for a rule is the route that needs it. The rule then
depends on a request, a client library and an environment variable. It cannot be tested
without them, a second entry point (a job, a command, another app) copies it, and changing a
provider means reading every route.

## Decision

- **Use cases live in `packages/core`**, one directory per feature with fixed file names:
  `domain.ts`, `ports.ts`, `validation.ts`, `service.ts`, `testing.ts`. A use case is
  `fn(ports, input: unknown)`. It parses, decides, and calls ports.
- **Core knows nothing outside itself.** It imports its own files, the pure part of
  `@template/errors`, and zod in `validation.ts` only. No SvelteKit, no Bun, no SDK, no
  `fetch`.
- **Adapters implement ports** in `packages/adapters`, one directory per outside service.
- **The app composes.** `apps/web/src/lib/server/container.ts` is the only place that joins
  ports to adapters. A route calls one use case and answers.
- **The rules are lists of what is allowed**, in `.dependency-cruiser.ts`, run by
  `bun run check:deps`. A new package or dependency is refused in core until it is listed.

## Consequences

- A use case is tested with in-memory ports, in milliseconds, with no server.
- A second app or a worker reuses the use cases by composing its own container.
- One feature touches more files than a route with everything in it. The generators
  (`bun run feature:new`) write them, and the fixed names make them easy to find.
- We refused a dependency injection library: one function that returns an object does the
  same job and the compiler checks it.
- We refused one `src/lib/server` folder per app instead of packages: only a package
  boundary makes a forbidden import fail to resolve.
