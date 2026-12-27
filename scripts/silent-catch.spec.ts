import { expect, it } from 'vitest';
import { AllowList } from './lib/report';
import { tempRepo } from './lib/temp-repo';
import { silentCatchRule, silentCatches } from './silent-catch';

const guards = (code: string) => silentCatches(code).map(({ guard }) => guard);

it('flags a literal fallback that swallows a port call, a helper given the ports, or an injected object', () => {
	expect(
		guards(`export async function drain(ports, probe, input) {
	const budget = await startBudget(ports, input).catch(() => null);
	const listed = await probe.list('all').catch(() => []);
	try {
		await ports.store.flush();
	} catch {}
	try {
		await probe.ping();
	} catch (error) {
		return false;
	}
}`)
	).toEqual(['startBudget', 'probe.list', 'ports.store.flush', 'probe.ping']);
});

it('flags closing a handle an adapter returned, even when assigned after its declaration', () => {
	expect(
		guards(`export async function test(ports) {
	let opened;
	opened = await ports.clients.open();
	await opened.close().catch(() => undefined);
}`)
	).toEqual(['opened.close']);
});

it('passes a handler that logs or rethrows, a parse probe and a local promise chain', () => {
	expect(
		guards(`export async function fine(ports, event, text, work) {
	await ports.store.flush().catch((error) => {
		log.warn('flush_failed', { error });
		return null;
	});
	try {
		await ports.store.flush();
	} catch (error) {
		throw new AppError('unavailable', 'store down', { cause: error });
	}
	const body = await event.request.json().catch(() => null);
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
	const chain = Promise.resolve().then(work, work).catch(() => undefined);
	try {
		body.replace('a', 'b');
	} catch {}
}`)
	).toEqual([]);
});

function check(files: Record<string, string>, allowed: Record<string, string> = {}) {
	return silentCatchRule(tempRepo(files), new AllowList('x', 'silent-catch', allowed)).map(
		(v) => `${v.file}:${v.line}`
	);
}

const SWALLOW = 'export const go = (ports) => ports.queue.take().catch(() => null);';

it('checks features and the server side of apps, never specs, adapters or the browser', () => {
	expect(
		check({
			'packages/core/src/orders/service.ts': SWALLOW,
			'apps/web/src/routes/orders/+page.server.ts': SWALLOW,
			'apps/web/src/lib/server/container.ts': SWALLOW,
			'apps/web/src/hooks.server.ts': SWALLOW,
			'apps/web/src/lib/upload.ts': SWALLOW,
			'packages/adapters/src/queue/queue.ts': SWALLOW,
			'packages/core/src/orders/service.spec.ts': SWALLOW
		}).toSorted()
	).toEqual([
		'apps/web/src/hooks.server.ts:1',
		'apps/web/src/lib/server/container.ts:1',
		'apps/web/src/routes/orders/+page.server.ts:1',
		'packages/core/src/orders/service.ts:1'
	]);
});

it('honours an allow-list entry keyed by file and guarded call', () => {
	const file = 'packages/core/src/orders/service.ts';
	expect(check({ [file]: SWALLOW }, { [`${file}#ports.queue.take`]: 'reason' })).toEqual([]);
});
