# Code organization

Keep the codebase clean by giving each thing **one home** and reusing it. Never restate a
fact that already lives somewhere. Read this before you add a file, and search for an
existing home before you make a new one. How things work goes in `docs/architecture/`, how to
do them in `docs/guides/`, why in `docs/decisions/`, how the interface behaves in
`DESIGN.md`. All of it is in English, and `docs/README.md` lists every page.

A rule that names a check in brackets fails that check. The others are for you and the
reviewer.

## The shape

Hexagonal. Dependencies point inward only, and `.dependency-cruiser.ts` refuses the rest
(`bun run check:deps`).

- **Features** live in `packages/core/src/<feature>/`: a plural or uncountable name, fixed
  file names, specs beside them (`feature-files`).
  - `domain.ts`: entities, constants and rules. Imports other `domain.ts` files and the pure
    part of `@template/errors`. It takes `now`, ids and random bytes as arguments, so the
    same call always gives the same answer (`lint`).
  - `ports.ts`: interfaces the use cases need from outside. Imports only `domain.ts` and
    other `ports.ts`.
  - `validation.ts`: zod schemas for what a caller may send, written by hand, never derived
    from a table. Neither the rest of core nor a route imports zod.
  - `service.ts`: the use cases, `fn(ports, input: unknown)`. Parse first, then decide, then
    call ports, and throw `AppError` to refuse.
  - `testing.ts`: the ports in memory, for specs.
- **Core sees only itself.** `packages/core` imports its own files, `@template/errors`
  (never its `http`) and zod. No SvelteKit, no Bun or Node module, no SDK, no `fetch`. The
  rule is a list of what is allowed, so a package you add is refused in core by default.
- **Adapters** implement ports in `packages/adapters/src/<service>/`, one directory for each
  thing outside. They import core for its types, never an app and never `packages/ui`.
- **Apps** compose. `apps/web/src/lib/server/container.ts` joins ports to adapters. Only it
  and `hooks.server.ts` import adapters. A route reads the request, calls one use case and
  answers: form actions through `formAction`, JSON endpoints through `endpoint`. It holds no
  rule.
- **`packages/ui`** is everything visible that is not a page. It knows neither core nor
  adapters.
- **Workspace imports** use package names (`@template/core/health/service`), declared as
  `"workspace:*"` in the importer's `package.json`.
- **SvelteKit 3**: `src/lib` is `#lib/*`, never `$lib`. Environment variables are declared in
  `src/env.ts` and read from `$app/env/private`. Runes only, no `svelte/store`, no
  `$app/stores` (`lint`).

The picture is in [the overview](docs/architecture/overview.md), the recipe in
[adding features](docs/guides/adding-features.md), the reasons in
[ADR 0001](docs/decisions/0001-hexagonal-core.md).

## One home per concept

| Concept                                           | Its one home                                                     |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| Rules and use cases                               | `packages/core/src/<feature>/{domain,service}.ts`                |
| What input is accepted                            | `packages/core/src/<feature>/validation.ts`                      |
| `AppError`, codes, statuses, `FieldError`         | `packages/errors/src/app-error.ts`                               |
| Zod failure to field codes                        | `parse` in `packages/errors/src/parse.ts`                        |
| Error to answer                                   | `packages/errors/src/http.ts`, used by apps only                 |
| Runtime logs                                      | `log` in `packages/errors/src/log.ts`                            |
| What must not reach a log or a span               | `packages/errors/src/redact.ts`                                  |
| Traces                                            | `packages/adapters/src/trace/`                                   |
| Outbound HTTP                                     | `packages/adapters/src/http/`                                    |
| Which adapter serves which port                   | `apps/web/src/lib/server/container.ts`                           |
| Environment variables                             | `apps/web/src/env.ts`, examples in `.env.example`                |
| Headers of every response                         | `apps/web/src/hooks.server.ts`                                   |
| Content security policy, shared SvelteKit options | `packages/ui/src/kit/vite.ts`                                    |
| Tokens and base styles                            | `packages/ui/src/app.css`                                        |
| How the interface behaves, copy rules             | `DESIGN.md`                                                      |
| Layer rules                                       | `.dependency-cruiser.ts`                                         |
| Code pattern rules                                | `oxlint.config.ts`, `scripts/lint-restrictions.ts`               |
| Svelte template rules                             | `scripts/check-svelte.ts`                                        |
| Repository rules                                  | `scripts/rules.ts` (the list), one module per rule in `scripts/` |
| New code skeletons                                | `scripts/scaffold/`                                              |
| The production image                              | `deploy/Dockerfile`                                              |

Derive instead of duplicating. If the same value or rule is in two places, make it one.

## Catalog

Generated by `bun run catalog`; `check:invariants` fails when it is stale. Search it before writing a helper, schema or component, and extend what is listed instead of adding a sibling.

- `@template/adapters/health/http-probe`: httpProbe
- `@template/adapters/http/client`: send
- `@template/adapters/trace/http-client`: clientSpan
- `@template/adapters/trace/trace`: currentTrace, installTracing, withSpan, serverSpan
- `@template/core/health/domain`: PROBE_TIMEOUT_MS, ProbeResult, failing
- `@template/core/health/ports`: Probe, HealthPorts
- `@template/core/health/service`: checkHealth
- `@template/errors/app-error`: AppErrorCode, AppError, FieldCode, isFieldCode, fieldsText, FieldError
- `@template/errors/field-text`: FIELD_TEXT
- `@template/errors/http`: handleError, failFrom, apiError
- `@template/errors/log`: LogLevel, LogFields, LogRecord, jsonLineSink, configureLog, logContext, spanSafe, log
- `@template/errors/parse`: parse
- `@template/errors/redact`: redactUrls
- `@template/ui/kit/vite.js`: kitOptions

## Stay clean

- **Reuse before you write.** Search the catalog above. Extend a use case or an adapter, do
  not start a parallel one.
- **Start new code from its generator**: `bun run feature:new`, `usecase:new`,
  `adapter:new`, `route:new`. They write the shape the checks expect and refuse to
  overwrite.
- **A bug is fixed where it is born.** Read every caller of the function you change, then
  fix the shared cause once.
- **No code for later.** No option, layer or type nobody asked for.
- **Delete, don't accumulate.** Dead code fails `check:unused`, copied code `check:dupes`.
- **No barrel files** (`barrels`). `exports` in `package.json` map to real files.
- **Almost no comments.** The default is none. One line, at most two per file, only for a
  constraint the code cannot state (`source-size`), and none in configuration files
  (`config-comments`). Explanations go in `docs/`.
- **Files stay under 400 lines of code**, specs included (`source-size`).
- **An exception carries its reason.** An allow-list entry, a disabled lint rule or a
  `check-svelte-ignore` says why, and fails when it excuses nothing any more.
- **Visible elements come from `packages/ui`.** Apps render no raw `button`, `select`,
  `textarea`, `dialog`, `table` and the like, no inline `style`, and import no UI library
  directly (`scripts/check-svelte.ts`). A special look is a variant of the component.
- **`$effect` only talks to something outside Svelte**: timers, DOM APIs, subscriptions.
  What follows from state is `$derived`. Never copy a prop into state with it.
- **Drafts follow the server.** Seed an editable draft from a prop with a writable
  `$derived(prop)`, not `$state(untrack(...))`, and reload with `refreshAll()`, never
  `invalidate` or `invalidateAll` (`scripts/check-svelte.ts`, `lint`).
- **Forms say whether they reset** (`scripts/check-svelte.ts`). The default blanks bound
  fields, and the next save would write the blanks.
- **Refused fields show on the page.** Every field an action can refuse has a place in the
  markup for its code.
- **Saves send only what changed**, or the version they started from, so a stale tab never
  undoes another one's save. Loaded values in hidden inputs fail `scripts/check-svelte.ts`.
- **Focus never lands on `body`.** After closing, deleting or saving, move it on purpose
  (`DESIGN.md`, KB3).
- **What defines a view is in the address**: filters, order, page, tab. Nothing is kept in
  `localStorage` or `sessionStorage` (`lint`).
- **Lists are bounded.** A read that can return many rows takes a limit and a cursor, never
  an offset, and never returns everything.
- **Write the efficient idiom**: `Set.has` for lookups, one pass instead of several, no useless
  spread, await or copy (`lint`).
- **Types tell the truth.** TypeScript is strict everywhere (`tsconfig.base.json`): no `any`, no
  cast to silence the compiler (`typecheck`, `lint`).
- **A contract is a named type**, never `ReturnType<typeof ...>` across files.
- **New logic leaves one spec that fails without it.** No specs of wiring or wording.

## Invariants

- **A route calls at most one use case that writes** and never imports an adapter
  (`route-logic`, `check:deps`). Several writes belong in one use case.
- **Input is parsed before it is read**, never cast (`unknown-parsed`, `lint`). What an
  adapter reads from outside is input too.
- **Zod messages are field codes** from `packages/errors/src/app-error.ts`
  (`field-codes`).
- **A use case refuses with `AppError`.** Anything else is a 500 with code `internal` and an
  id. Core never throws a plain `Error`, and nobody branches on `error.message` (`lint`).
- **Every app exports `handleError`** (`handle-error`). Nothing internal reaches a caller.
- **An unknown id is `not_found`**, also when deleting, never a silent success.
- **Everything that goes out goes through an adapter and has a deadline**
  (`outbound-bounds`). `fetch` is called only in `packages/adapters/src/http/` (`lint`).
- **No failure disappears.** A `catch` that falls back to a literal around a port logs the
  error or rethrows (`silent-catch`). An `AppError` thrown from a `catch` carries the caught
  one as `cause` (`lint`).
- **One logger.** `log.info('snake_case_event', { fields })` from `@template/errors/log`,
  never `console.*` outside `scripts/`. Ids name their entity (`invoiceId`, not `id`), and
  no field holds an address, a file name, a URL or content (`lint`). See
  [observability](docs/architecture/observability.md).
- **OpenTelemetry stays in `packages/adapters/src/trace/`** (`check:deps`). Others use
  `withSpan`.
- **Only `apps/*/src/env.ts` reads the environment** (`lint`). Everything else is given
  values.
- **Dynamic answers are never cached**: `hooks.server.ts` marks them `no-store`.
- **A `load` never fetches its own endpoint** (`self-fetch`). It calls the use case.
- **Specs never mock our own modules** (`spec-mocks`). Use the ports in `testing.ts`.
- **Secrets never enter the repository** (`check:secrets`). `.env` is ignored,
  `.env.example` holds no real value.
- **Actions and images are pinned** by commit and by digest (`pins`), and a workflow job
  holds no more than it needs (`workflow-trust`).
- **Configuration and scripts are TypeScript or JSON**, never `.js` (`configs-ts`).

## Building on it

The template decides the structure and leaves the product open
([ADR 0006](docs/decisions/0006-nothing-about-the-product.md)). When you need one of these,
put it here, write an ADR for the choice, and extend the checks in the same change.

- **Database**: `packages/db`, implementing the ports of core: schema, migrations, one
  repository per feature. Core still refuses it. The connection is opened in `container.ts`.
  Specs run on the real engine, not on a mock.
- **Identity**: an adapter that turns a request into an `actor`, called in `hooks.server.ts`
  and kept in `event.locals`. Use cases gain an argument, `fn(ports, actor, input)`, and
  decide there what the actor may do. A route never compares roles. Never tell a caller
  whether an account exists.
- **Tenancy**: the tenant is part of the `actor`, checked by the use case and applied to
  every query in one helper of `packages/db`. Add a rule that refuses a query without it
  before the second table exists.
- **Languages**: copy moves into message files, one per language. Field and error codes are
  already independent of words. Prompts and logs stay in English.
- **UI kit**: components in `packages/ui/src/components/`, tokens in `app.css`. The library
  is a dependency of `packages/ui` only. Fill in `Yours to decide` in `DESIGN.md`.
- **Jobs**: `apps/worker`, another composition root calling the same use cases. A job is
  idempotent. Asking for one is a port of core.
- **Mail, files, payments, models**: a port in the feature that needs it, an adapter in
  `packages/adapters/src/<service>/`, a fake in `testing.ts`.
- **Another app**: `apps/<name>` with its own container.

Steps for the packages are in [adding packages](docs/guides/adding-packages.md).

## Naming

- Branches: `<type>/<kebab-summary>`.
- Commits and pull request titles: Conventional Commits, `type(scope): summary`, no
  capitals, at most 72 characters. Types: feat, fix, docs, refactor, perf, test, build, ci,
  chore, revert.
- Files: kebab-case, `.svelte` included (`lint`).
- Use cases and ports: `get*` one item, `list*` a collection, `read*` content, `remove*` to
  erase. No exported `load*`, `fetch*` or `find*` in a service (`lint`).
- Error codes, field codes and log events: snake_case.
- Words of the product, not of the machine: `invoice`, not `entity`, `item` or `record`.
- No em or en dashes anywhere, documents included (`dashes`).

## Git & PRs

- Commit and push only when asked. Work on a branch and open a pull request. Merges are
  squashed with the title as subject, after `ci` and `semgrep` are green
  (`.github/rulesets/main.json`, applied by `.github/repo-setup.sh`).
- `lefthook.yml` runs the quick checks on staged files at commit and the wider ones at push.
  Never go around it, never force-push `main`.
- CI (`.github/workflows/ci.yml`) is the authority. Its `ci` job gathers all the others.

## Workflow

- `mise install && bun install`, then `bun run dev`. The rest is in
  [local development](docs/guides/local-development.md).
- Bun is the only runtime. Tools from `node_modules` run as `bunx --bun <tool>`. Never name
  a package script `check`: `bun check` is the type checker.
- The heavy scripts queue on `scripts/gate-lock.ts`, so agents working in parallel do not
  exhaust the machine. Run one spec with `bunx --bun vitest run <file>`.
- `bun scripts/check-invariants.ts <rule>` runs one repository rule.
- After changing an export, `bun run catalog`.
- After touching a guard or a rule in core, `bun run test:mutation`: it breaks the changed
  lines on purpose, and a spec must notice each time.
- Look at what you changed in a browser, at 1280 and 375 px, light and dark, with the
  keyboard.
- Guided workflows are in `.agents/skills/`: `start-project`, `add-feature`, `web-qa`.
- A decision that is hard to undo gets an ADR from
  [the template](docs/decisions/template.md).

## Done means

`bun run lint`, `typecheck`, `check:invariants`, `check:secrets`, `check:deps`,
`check:unused`, `check:dupes`, `test` and `test:e2e` pass, and the documents that describe
what changed say so.
