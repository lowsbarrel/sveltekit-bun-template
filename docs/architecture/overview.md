# Overview

One SvelteKit 3 app on Bun, built as a hexagon: use cases in a core that knows no framework,
adapters around it for everything outside, an app that joins the two. The rules are in
[AGENTS.md](../../AGENTS.md), the reasons in
[ADR 0001](../decisions/0001-hexagonal-core.md).

## Who may import whom

```mermaid
flowchart LR
	web["apps/web<br/>routes, container"] --> core["packages/core<br/>use cases, ports"]
	web --> adapters["packages/adapters<br/>http, trace, health"]
	web --> ui["packages/ui<br/>styles, shared Kit options"]
	web --> errors["packages/errors<br/>AppError, parse, log"]
	adapters -. implements ports of .-> core
	adapters --> errors
	core --> errors
```

An arrow that is not drawn is refused by `bun run check:deps`. The lists in
`.dependency-cruiser.ts` say what is allowed, so a new package starts refused in core.

| Package             | Holds                                                                      | Never holds                           |
| ------------------- | -------------------------------------------------------------------------- | ------------------------------------- |
| `packages/core`     | One directory per feature: rules, ports, schemas, use cases                | A framework, an SDK, `fetch`, a clock |
| `packages/adapters` | One directory per outside service: requests, tracing, the health probe     | A business rule                       |
| `packages/errors`   | `AppError` and codes, `parse`, the logger, redaction, the answers for apps | Anything about one feature            |
| `packages/ui`       | Styles and tokens, shared SvelteKit options, components once you add them  | Data loading, use cases               |
| `apps/web`          | Routes, hooks, environment, the container                                  | A rule, a client for a service        |
| `scripts`           | The checks and the generators                                              | Code the app runs                     |

## Inside a feature

`packages/core/src/<feature>/` has fixed file names, so you know where to look.

| File            | Holds                                | May import                                          |
| --------------- | ------------------------------------ | --------------------------------------------------- |
| `domain.ts`     | Types, constants, rules              | other `domain.ts`, `@template/errors`               |
| `ports.ts`      | What the use cases need from outside | `domain.ts`, other `ports.ts`                       |
| `validation.ts` | Schemas for input                    | `domain.ts`, zod                                    |
| `service.ts`    | Use cases                            | the three above, other services, `@template/errors` |
| `testing.ts`    | The ports in memory                  | the feature                                         |

`health` is the example that ships. It has no `validation.ts` because it takes no input.

## A request, end to end

`GET /api/health` crosses every layer:

1. `apps/web/src/hooks.server.ts` opens the span of the request, and adds the security headers
   and `no-store` to the answer.
2. `apps/web/src/routes/api/health/+server.ts` is one line:
   `export const GET = endpoint(({ health }) => checkHealth(health));`
3. `endpoint` passes the `container`, one key per feature with its ports in it, and turns the
   result into JSON.
4. `checkHealth` in `packages/core/src/health/service.ts` runs every probe with a deadline
   and throws `AppError('unavailable')` when one fails.
5. A probe is a `Probe`, the port. `packages/adapters/src/health/http-probe.ts` implements
   it with a request to one of the `HEALTH_URLS`.
6. An `AppError` comes back as `{ code, id }` with its status. Anything else goes to
   `handleError`. See [errors](errors.md).

Forms take the same path through `formAction`. A `load` calls the use case directly: what it
throws reaches `handleError` and the error page.

## The container

`apps/web/src/lib/server/container.ts` exports one object, `container`, typed `Container`. It
is built once when the server starts, from adapters and from the variables declared in
`src/env.ts`. It is the only place that knows which adapter serves which port. Specs do not
use it: they pass the fakes of `testing.ts` to the use case.

What belongs to one request, such as who is asking, is not in the container. It is an
argument of the use case.

## Where the rest is

- [Errors](errors.md), [observability](observability.md), [security](security.md),
  [testing](testing.md)
- [Adding a feature](../guides/adding-features.md),
  [adding a package or an app](../guides/adding-packages.md)
