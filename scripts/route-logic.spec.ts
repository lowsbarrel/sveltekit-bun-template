import { expect, it } from 'vitest';
import { AllowList } from './lib/report';
import { tempRepo } from './lib/temp-repo';
import { routeLogicRule } from './route-logic';

const ROUTE = 'apps/web/src/routes/orders/+page.server.ts';
const IMPORTS = `import { archiveOrder, listOrders, renameOrder } from '@template/core/orders/service';
import { formAction } from '#lib/server/form-action';
`;

function check(route: string, allowed: Record<string, string> = {}, file = ROUTE) {
	const ctx = tempRepo({ [file]: IMPORTS + route });
	return routeLogicRule(ctx, new AllowList('x', 'route-logic', allowed)).map(
		(v) => `${v.line}: ${v.msg.split(':')[0]}`
	);
}

const TWICE = `export const actions = {
	rename: formAction(async (container, { fields }) => {
		await renameOrder(container.orders, fields);
		await archiveOrder(container.orders, fields);
	})
};`;

it('flags two writes in one action, and a write in a loop', () => {
	expect(check(TWICE)).toEqual(['4: actions.rename runs 2 writes (renameOrder, archiveOrder)']);
	const loops = `export const actions = {
	all: formAction(async (container, { form }) => {
		for (const id of form.getAll('ids')) await archiveOrder(container.orders, { id });
	}),
	each: formAction((container, { form }) =>
		Promise.all(form.getAll('ids').map((id) => archiveOrder(container.orders, { id })))
	)
} satisfies Actions;`;
	expect(check(loops)).toEqual([
		'5: actions.all calls archiveOrder in a loop',
		'8: actions.each calls archiveOrder in a loop'
	]);
});

it('flags two writes in an endpoint, declared either way', () => {
	const body = '{ await renameOrder(c, i); await archiveOrder(c, i); }';
	const file = 'apps/web/src/routes/api/orders/+server.ts';
	expect(check(`export const POST = endpoint(async (c, i) => ${body});`, {}, file)).toHaveLength(1);
	expect(check(`export async function PUT() ${body}`, {}, file)).toHaveLength(1);
});

it('passes one write per branch, and reads beside a write', () => {
	const route = `export const actions = {
	either: formAction(async (container, { fields }) => {
		if (fields.name) await renameOrder(container.orders, fields);
		else await archiveOrder(container.orders, fields);
	}),
	early: formAction(async (container, { fields }) => {
		if (fields.name) {
			await renameOrder(container.orders, fields);
			return;
		}
		await archiveOrder(container.orders, fields);
	}),
	reads: formAction(async (container, { fields }) => {
		await renameOrder(container.orders, fields);
		return { orders: await listOrders(container.orders, fields), more: await listOrders(container.orders, {}) };
	})
};`;
	expect(check(route)).toEqual([]);
});

it('flags a route or a page that imports an adapter, never the container', () => {
	const code = "import { httpProbe } from '@template/adapters/health/http-probe';\n";
	const ctx = tempRepo({
		'apps/web/src/routes/api/health/+server.ts': code,
		'apps/web/src/routes/+page.svelte': `<script lang="ts">\n${code}</script>\n<p>It's here</p>`,
		'apps/web/src/lib/server/container.ts': code
	});
	expect(
		routeLogicRule(ctx)
			.map(({ file, line }) => `${file}:${line}`)
			.toSorted()
	).toEqual(['apps/web/src/routes/+page.svelte:2', 'apps/web/src/routes/api/health/+server.ts:1']);
});

it('honours an allow-list entry keyed by file and handler', () => {
	expect(check(TWICE, { [`${ROUTE}#actions.rename`]: 'reason' })).toEqual([]);
});
