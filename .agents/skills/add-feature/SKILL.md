---
name: add-feature
description: Add a feature, use case, page, endpoint or outbound adapter to this repo end to end, starting from the generators and ending with a green gate. Use when asked to build or add a feature, a use case, a page, an API endpoint or an integration with an outside service.
---

# Add a feature

The recipe with its reasons is [docs/guides/adding-features.md](../../../docs/guides/adding-features.md): read it first.
This file is the order of work. Run everything from the repo root.

## 1. Ask only what changes the build

Look in the Catalog of [AGENTS.md](../../../AGENTS.md) for a use case, port or component to reuse. Then settle with the
owner what the request leaves open and the code cannot answer:

- Who may do it? The template has no identity: the first feature that needs one needs a decision (step 6).
- Must the data survive a restart? The template has no database either: same.
- Can it be undone? If not, the page asks before it acts.
- Does it call an outside service? Then it needs a port, an adapter and a deadline.

State the assumptions you made.

## 2. Generate

```sh
bun run feature:new widgets                  # the core feature, its fakes and its spec
# shape its domain.ts now: usecase:new and adapter:new build on it
bun run usecase:new widgets rename-widget    # one more use case; the verb decides its shape
bun run adapter:new inventory-api widgets    # an HTTP adapter for the feature's store port, after the use cases
bun run route:new 'widgets/[id]'             # a page; add --endpoint for a JSON handler
```

Feature names are plural or mass nouns in kebab-case, use cases are `<verb>-<noun>`. The generators refuse to overwrite
and print what is left to do: `bun install` when they added zod to a package, and the wiring. Skip the ones the task does
not need. `adapter:new` refuses a port method that was reshaped by hand: run it before you change signatures, or write
that adapter yourself.

## 3. Fill in, from the inside out

1. `packages/core/src/<feature>/domain.ts`: entities, constants, rules. No clock, no ids, no chance, no I/O.
2. `ports.ts`: what the use cases need from outside, in the words of the feature, not of the service behind it.
3. `validation.ts`: the zod schemas of the inputs, with a bound on every text and list.
4. `service.ts`: `fn(ports, input: unknown)`. `parse(schema, input)` comes first, unknown ids are `not_found`, every
   failure is an `AppError`.
5. `testing.ts` and `service.spec.ts`: in-memory fakes of the ports, then one case per rule: right input, refused input,
   unknown id, a port that fails.
6. `packages/adapters/src/<service>/`: implements the port. JSON over HTTP goes through `jsonClient`
   (`packages/adapters/src/http/json-client.ts`, written by the first `adapter:new`), anything else through `send` in
   `client.ts` beside it, with a signal that ends the call. Answers are validated before use.
7. `apps/web/src/lib/server/container.ts`: one key per feature with its ports. A new variable goes in
   `apps/web/src/env.ts` and `.env.example`.
8. `apps/web/src/routes/`: the route calls one use case. A load uses `container.<feature>`, a form action `formAction`,
   a `+server.ts` `endpoint`. No rule, no zod and no second write here.
9. The page follows [DESIGN.md](../../../DESIGN.md). It starts with a `<title>` and an `<h1>`; controls come from
   `packages/ui/src/components/`, and one that is missing is written there first.
10. `apps/web/e2e/`: the main path through the built app, when there is a new page or endpoint.

## 4. Gate

```sh
bun run catalog
bun run format
bun run lint && bun run typecheck && bun run check:invariants && bun run check:secrets
bun run check:deps && bun run check:unused && bun run check:dupes
bun run test && bun run test:e2e
```

A finding is fixed where it is born. An allow-list entry needs a reason that is still true in six months. For a new page,
finish with the `web-qa` skill on that page.

## 5. Report

Say what was built, the assumptions, what was not done, and paste the result of each command you ran.

## 6. When it needs something the template does not have

A database, identity, a second app or a worker is a decision of the owner, not of the feature. Propose it, record it in
`docs/decisions/` from `docs/decisions/template.md`, and follow
[docs/guides/adding-packages.md](../../../docs/guides/adding-packages.md).
