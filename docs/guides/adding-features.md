# Adding a feature

From the inside out: what is true, what the use cases need, the use cases, who answers for the
outside, and last the page. This guide follows one feature, `widgets`, kept by another
service. The shape is explained in the [overview](../architecture/overview.md). The
`add-feature` skill in `.agents/skills/` takes an agent through the same steps.

## 1. Generate it

```sh
bun run feature:new widgets                 # the core feature, with one use case
bun run usecase:new widgets rename-widget   # one more: the verb decides its shape
bun run adapter:new inventory-api widgets   # an adapter over HTTP for the port
bun run route:new 'widgets/[id]'            # a page, or an endpoint with --endpoint
```

Features have a plural or uncountable name. A use case is a verb and a noun: `get`, `list`,
`create`, `remove`, and anything else is a change to one item. The generators never overwrite,
and print what is left to do. If a `package.json` changed, run `bun install`. Generate the
adapter after the use cases, because it implements the methods it finds.

## 2. Say what is true: `domain.ts`

Replace the example fields with yours, and put the rules beside them.

```ts
export interface Widget {
	id: string;
	name: string;
	retiredAt: Date | null;
}

export const NAME_MAX = 160;

export function canRename(widget: Widget, now: Date): boolean {
	return widget.retiredAt === null || widget.retiredAt > now;
}
```

No clock, no random values, no requests. What changes from one call to the next is an argument.

## 3. Say what you need: `ports.ts`

```ts
import type { Widget } from './domain';

export interface WidgetStore {
	get(id: string): Promise<Widget | null>;
	rename(id: string, changes: { name: string }): Promise<Widget | null>;
}

export interface WidgetPorts {
	widgets: WidgetStore;
}
```

Use the words of the feature, not those of the service behind it. A list takes a limit. If the
use case needs the time, that is a port too: `now(): Date`.

## 4. Say what you accept: `validation.ts`

```ts
import { z } from 'zod';
import { NAME_MAX } from './domain';

const widgetName = z.string().trim().min(1).max(NAME_MAX);

export const renameWidgetInput = z.object({ id: z.uuid(), name: widgetName });
```

Give every text and every list a maximum. `parse` turns a failure into field codes, so messages
are not needed. If you write one, it is a code from `packages/errors/src/app-error.ts`.

## 5. Decide: `service.ts`

```ts
export async function renameWidget(ports: WidgetPorts, input: unknown): Promise<Widget> {
	const { id, ...changes } = parse(renameWidgetInput, input);
	const updated = await ports.widgets.rename(id, changes);
	if (updated === null) throw new AppError('not_found', 'widget not found');
	return updated;
}
```

- Parse first. After that line the types are true.
- An unknown id is `not_found`, also when removing.
- A rule refuses with an `AppError` ([codes](../architecture/errors.md)).
- Independent calls run together, with `Promise.all`.
- Writes that must succeed or fail together are one method of the port.
- To use another feature, take its ports as well and call its use case.

`testing.ts` holds the port in memory. Keep it honest when the port grows, and write one case in
`service.spec.ts` for each thing the use case refuses. See
[testing](../architecture/testing.md).

## 6. Reach outside: `packages/adapters`

The generated adapter calls a JSON service over HTTP. Match its paths and its schema to the real
one, and run its spec against a local server that answers like it.

- Requests go through `send` in `packages/adapters/src/http/client.ts`. It asks for a `signal`,
  opens a span and passes the trace on.
- What comes back is parsed before core sees it.
- A service that does not answer is `AppError('unavailable')` with the `cause`.
- An SDK stays in this package. Add it to `ADAPTER_SDKS` in `oxlint.config.ts`, so that nobody
  imports it elsewhere.

Data of your own needs a [database package](adding-packages.md) in place of this step.

## 7. Join them: `container.ts`

```ts
export interface Container {
	readonly health: HealthPorts;
	readonly widgets: WidgetPorts;
}

export const container: Container = {
	health: { probes: HEALTH_URLS.map(httpProbe) },
	widgets: { widgets: inventoryApi(INVENTORY_URL) }
};
```

Declare `INVENTORY_URL` in `apps/web/src/env.ts` with a schema, and add it to `.env.example`. If
the app is useless without that service, give it a probe.

## 8. Show it: `apps/web/src/routes`

The generated route calls `checkHealth`, so that it works at once. Put your use case in its
place.

```ts
import { getWidget, renameWidget } from '@template/core/widgets/service';
import { container } from '#lib/server/container.js';
import { formAction } from '#lib/server/form-action.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => ({
	widget: await getWidget(container.widgets, { id: params.id })
});

export const actions: Actions = {
	rename: formAction(({ widgets }, { fields, event }) =>
		renameWidget(widgets, { ...fields, id: event.params.id })
	)
};
```

- A `load` needs no wrapper: an `AppError` reaches the error page with its status.
- `formAction` gives you the text fields as `fields`, everything as `form`, and the `event`. What
  you return reaches the page as `form`. Returning nothing answers `{ ok: true }`.
- An endpoint is `endpoint((container, event) => ...)`, and what it returns becomes JSON.
- One write per action. Two writes are one use case.
- Take the id from the address, not from a hidden field.

The page follows [DESIGN.md](../../DESIGN.md). It starts with a `<title>` and an `<h1>`.
Buttons, fields and tables come from `packages/ui/src/components/`, which is there once you
write the first one: apps may not use the raw elements. With `use:enhance`, say what happens to
the fields:

```svelte
<form method="POST" action="?/rename" use:enhance={() => ({ update }) => update({ reset: false })}>
```

A refused form comes back as `form.code` and `form.fields`. Show each code in words next to its
field.

## 9. Finish

```sh
bun run catalog
bun run format
bun run lint && bun run typecheck && bun run test
bun run check:invariants && bun run check:deps && bun run check:unused && bun run check:dupes
bun run test:e2e
```

Then open the page at 1280 and at 375 pixels, and use it with the keyboard. If you decided
something that is hard to undo, write an [ADR](../decisions/template.md).
