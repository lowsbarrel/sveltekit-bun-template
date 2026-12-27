import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ROOT } from './lib/files';
import { tempRepo } from './lib/temp-repo';
import { RESTRICTIONS } from './lint-restrictions';

const SERVICE = 'packages/core/src/*/service.ts';
const DOMAIN = 'packages/core/src/*/domain.ts';
const ADAPTER = 'packages/adapters/src/*/client.ts';

const CASES: [rule: string, file: string, bad: string, good: string][] = [
	['event name', SERVICE, "log.info('Order Paid');", "log.info('order_paid');"],
	['computed event name', SERVICE, 'log.info(event);', "log.info('order_paid');"],
	['reserved field', SERVICE, "log.info('a', { level: 1 });", "log.info('a', { depth: 1 });"],
	['spread log object', SERVICE, "log.info('a', { ...x.log });", "log.info('a', { ...x });"],
	['personal field', SERVICE, "log.info('a', { email });", "log.info('a', { userId });"],
	[
		'personal span field',
		ADAPTER,
		"withSpan('a', { url }, work);",
		"withSpan('a', { host }, work);"
	],
	['bare id', SERVICE, "log.info('a', { id });", "log.info('a', { orderId });"],
	['quoted key', SERVICE, "log.info('a', { 'x': 1 });", "log.info('a', { x: 1 });"],
	[
		'error as text',
		SERVICE,
		"log.warn('a', { error: error.message });",
		"log.warn('a', { error });"
	],
	[
		'catch without a binding',
		SERVICE,
		"try { a(); } catch { log.warn('a'); }",
		"try { a(); } catch (error) { log.warn('a', { error }); }"
	],
	[
		'catch callback without a binding',
		SERVICE,
		"a().catch(() => { log.warn('a'); });",
		"a().catch((error) => { log.warn('a', { error }); });"
	],
	[
		'AppError without its cause',
		ADAPTER,
		"try { a(); } catch (error) { throw new AppError('unavailable', 'a'); }",
		"try { a(); } catch (error) { throw new AppError('unavailable', 'a', { cause: error }); }"
	],
	[
		'branch on a message',
		SERVICE,
		"if (error.message === 'gone') a();",
		"if (error.code === 'not_found') a();"
	],
	['process.env', ADAPTER, 'a(process.env.KEY);', 'a(env.KEY);'],
	['Bun.env', ADAPTER, 'a(Bun.env.KEY);', 'a(Bun.version);'],
	[
		'plain Error',
		SERVICE,
		"throw new Error('broken');",
		"throw new AppError('internal', 'broken');"
	],
	['cast input', SERVICE, 'a(input as Order);', 'a(parse(schema, input));'],
	[
		'cast network JSON',
		ADAPTER,
		'const a = (await response.json()) as Order;',
		'const a = parse(schema, await response.json());'
	],
	['clock in the domain', DOMAIN, 'a(Date.now());', 'a(now);'],
	['new Date in the domain', DOMAIN, 'a(new Date());', 'a(new Date(now));'],
	['random id in the domain', DOMAIN, 'a(crypto.randomUUID());', 'a(id);'],
	['delete use case', SERVICE, 'function deleteOrder() {}', 'function removeOrder() {}'],
	['find use case', SERVICE, 'export function findOrder() {}', 'export function getOrder() {}'],
	[
		'delete port',
		'packages/core/src/*/ports.ts',
		'interface P { deleteOrder(): void }',
		'interface P { removeOrder(): void }'
	],
	[
		'browser storage',
		'apps/web/src/lib/*.ts',
		"window.localStorage.getItem('a');",
		'window.getSelection();'
	],
	[
		'void port call',
		SERVICE,
		'void ports.orders.remove(a);',
		'void ports.orders.remove(a).catch(b);'
	]
];

function flagged(files: Record<string, string>): string[] {
	const { root } = tempRepo({
		...files,
		'.oxlintrc.json': JSON.stringify({
			jsPlugins: [join(ROOT, 'scripts/lint-rules.ts')],
			categories: { correctness: 'off' },
			rules: { 'template/restricted-syntax': ['error', ...RESTRICTIONS] }
		})
	}).files;
	const run = Bun.spawnSync([join(ROOT, 'node_modules/.bin/oxlint'), '--format', 'unix'], {
		cwd: root
	});
	return [...run.stdout.toString().matchAll(/^(\S+?):\d+:\d+: /gm)]
		.map(([, file = '']) => file)
		.toSorted();
}

it('flags every restricted form once and accepts its replacement', () => {
	const files: Record<string, string> = {};
	const expected: string[] = [];
	for (const [rule, file, bad, good] of CASES) {
		const slug = rule.toLowerCase().replaceAll(/\W+/g, '-');
		const refused = file.replace('*', `${slug}-bad`);
		files[refused] = bad;
		files[file.replace('*', `${slug}-good`)] = good;
		expected.push(refused);
	}
	expect(flagged(files)).toEqual(expected.toSorted());
}, 30_000);

it('lets env.ts read the environment and specs do what the code may not', () => {
	expect(
		flagged({
			'apps/web/src/env.ts': 'a(process.env.KEY);',
			'packages/core/src/orders/service.spec.ts':
				"log.info('Any Text', { email }); throw new Error('a');"
		})
	).toEqual([]);
}, 30_000);
