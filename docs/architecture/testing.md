# Testing

A spec exists to fail when the code is wrong. Each kind of code has one place where that is
cheap to prove.

| Code                      | Spec                              | With                                                   |
| ------------------------- | --------------------------------- | ------------------------------------------------------ |
| `domain.ts`, `service.ts` | beside it, in `packages/core`     | the fakes of `testing.ts`, no server                   |
| An adapter                | beside it, in `packages/adapters` | the real thing: a local HTTP server, a file, an engine |
| `packages/errors`         | beside it                         | nothing                                                |
| Helpers of the app        | beside it, in `apps/web/src`      | the app's Vite configuration, so `$app/*` resolves     |
| Pages, headers, forms     | `apps/web/e2e`                    | Playwright on the built server                         |
| Checks and generators     | beside them, in `scripts`         | a temporary repository (`scripts/lib/temp-repo.ts`)    |

`bun run test` runs all but the browser ones, through two Vitest projects: `node` for packages
and scripts, `web` for the app. `bun run test:e2e` builds the app and starts it on port 4273.

## Rules

- **New logic leaves one spec that fails without it.** Wiring, wording and types need none.
- **Say what it does in the title**, as a sentence: `refuses an unknown id`.
- **Test through the use case**, not through its private helpers. The refusals matter most:
  unknown id, malformed input, a dependency that does not answer.
- **Never mock our own modules** (`spec-mocks` in `check:invariants`). A spec that replaces the
  use case checks the replacement. Pass a fake port. The one exception is the composition root,
  `#lib/server/container`, which a spec of an app helper may replace.
- **A spec without an assertion fails** (`requireAssertions`), and so does a focused or a
  disabled one (`lint`).
- **Nothing leaks between tests**: Vitest clears mocks and puts back spies, globals, variables
  and timers after each (`scripts/testing/vitest-setup.ts`).
- **No sleeping.** Wait for the event, or pass the time in: the domain takes `now` as an
  argument.

## Fakes

`packages/core/src/<feature>/testing.ts` holds the ports in memory. It is ordinary code that
keeps the promises of the port, not a list of canned answers, so many specs can share it:

```ts
import { expect, it } from 'vitest';
import { checkHealth } from './service';
import { fakeProbe } from './testing';

it('refuses when a probe fails', async () => {
	const down = fakeProbe('rates', () => Promise.reject(new Error('refused')));
	await expect(checkHealth({ probes: [down] })).rejects.toMatchObject({ code: 'unavailable' });
});
```

The adapter is tested against the real service or a local server that speaks like it. That is
where a wrong idea about the service shows.

## In the browser

Import `test` and `expect` from `apps/web/e2e/guards.ts`, never from Playwright. Then every test
also fails on an error in the console. `expectSound(page)` adds what each page owes: no axe
violation in light or in dark, and nothing wider than a phone. Call it once on every page you
add.

Keep these tests few: one for the path that matters on each page, the rest in core.

## Mutation

A green spec says that the code runs, not that the spec would notice a mistake.
`bun run test:mutation` makes the mistakes: it drops a guard, turns a comparison, swaps an
operator, in the lines of `packages/core` and `packages/errors` you changed since `main`, and
runs the specs that reach each one. A mutant that survives is a missing assertion.

- `--all` takes every line, `--files <glob>` every line of some files, `--list` only prints
  what it would do.
- A change that no spec could ever notice goes in `scripts/mutation/equivalent.ts` with the
  proof in one line.
- It is slow and on demand. Run it after touching a rule or a guard. It is not in CI.
