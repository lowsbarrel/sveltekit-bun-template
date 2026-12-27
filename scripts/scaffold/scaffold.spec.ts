import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { checkSvelte } from '../check-svelte';
import { context } from '../lib/context';
import { ROOT } from '../lib/files';
import { tempRepo } from '../lib/temp-repo';
import { RULES } from '../rules';
import { planFor } from './new';
import { apply, ensureImport, feature } from './text';

const ERRORS = 'packages/errors/src';
const CORE = 'packages/core/src/widgets';
const ADAPTER = 'packages/adapters/src/inventory-api/inventory-api';
const CODE_RULES = [
	'barrels',
	'dashes',
	'source-size',
	'feature-files',
	'outbound-bounds',
	'silent-catch',
	'unknown-parsed',
	'route-logic',
	'field-codes',
	'spec-mocks'
];
const USE_CASES = [
	'list-widgets',
	'create-widget',
	'rename-widget',
	'archive-widget',
	'remove-widget'
];

const manifest = (name: string, dependencies: Record<string, string>) =>
	JSON.stringify({ name, dependencies });

function repo() {
	const sources = readdirSync(join(ROOT, ERRORS)).filter((name) => !name.endsWith('.spec.ts'));
	const { root } = tempRepo({
		...Object.fromEntries(
			sources.map((name) => [`${ERRORS}/${name}`, readFileSync(join(ROOT, ERRORS, name), 'utf8')])
		),
		'packages/errors/package.json': manifest('@template/errors', { zod: '^4.0.0' }),
		'packages/core/package.json': manifest('@template/core', { '@template/errors': 'workspace:*' }),
		'packages/adapters/package.json': manifest('@template/adapters', {}),
		'packages/adapters/src/http/client.ts':
			'export declare function send(url: URL, init: RequestInit & { signal: AbortSignal }): Promise<Response>;\n',
		'apps/web/package.json': manifest('@template/web', {})
	});
	return {
		root,
		run: (...args: string[]) => apply(root, planFor(root, args)),
		file: (path: string) => readFileSync(join(root, path), 'utf8')
	};
}

function typeErrors(root: string, paths: readonly string[]): string[] {
	const { config } = ts.readConfigFile(join(ROOT, 'tsconfig.base.json'), (path) =>
		readFileSync(path, 'utf8')
	) as { config: { compilerOptions: object } };
	const { options } = ts.convertCompilerOptionsFromJson(
		{
			...config.compilerOptions,
			lib: ['es2024', 'dom'],
			types: ['bun'],
			typeRoots: [join(ROOT, 'node_modules/@types')],
			paths: {
				...Object.fromEntries(
					['core', 'errors'].map((name) => [
						`@template/${name}/*`,
						[join(root, `packages/${name}/src/*`)]
					])
				),
				zod: [join(ROOT, 'packages/errors/node_modules/zod')],
				vitest: [join(ROOT, 'node_modules/vitest')]
			}
		},
		root
	);
	const program = ts.createProgram(
		paths.map((path) => join(root, path)),
		options
	);
	return ts
		.getPreEmitDiagnostics(program)
		.map(
			(d) => `${d.file?.fileName ?? ''}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`
		);
}

it('writes a feature whose use case parses first, and never overwrites it', () => {
	const { run, file } = repo();
	expect(run('feature', 'widgets').toSorted()).toEqual([
		'packages/core/package.json',
		...['domain', 'ports', 'service.spec', 'service', 'testing', 'validation'].map(
			(name) => `${CORE}/${name}.ts`
		)
	]);
	expect(file(`${CORE}/service.ts`)).toContain(
		'getWidget(ports: WidgetPorts, input: unknown): Promise<Widget> {\n\tconst { id } = parse(getWidgetInput, input);'
	);
	expect(JSON.parse(file('packages/core/package.json'))).toMatchObject({
		dependencies: { '@template/errors': 'workspace:*', zod: '^4.0.0' }
	});
	const before = file(`${CORE}/service.ts`);
	expect(() => run('feature', 'widgets')).toThrow(/refusing to overwrite/);
	expect(file(`${CORE}/service.ts`)).toBe(before);
});

it('adds the schema, port method, use case, fake and spec of each kind of use case', () => {
	const { run, file } = repo();
	run('feature', 'widgets');
	run('usecase', 'widgets', 'rename-widget');
	expect(file(`${CORE}/ports.ts`)).toContain(
		'\trename(id: string, changes: { name: string }): Promise<Widget | null>;\n}'
	);
	expect(file(`${CORE}/validation.ts`)).toContain(
		'export const renameWidgetInput = z.object({ id: z.uuid(), name: widgetName });'
	);
	expect(file(`${CORE}/service.ts`)).toContain(
		'{\n\tconst { id, ...changes } = parse(renameWidgetInput, input);'
	);
	expect(file(`${CORE}/testing.ts`)).toContain('rename: (id, changes) => {');
	expect(file(`${CORE}/service.spec.ts`)).toContain("it('renameWidget saves the change");
	run('usecase', 'widgets', 'create-widget');
	expect(file(`${CORE}/validation.ts`).match(/const widgetName = /g)).toHaveLength(1);
});

it('refuses a use case it cannot add, and leaves the feature as it was', () => {
	const { run, file } = repo();
	run('feature', 'widgets');
	const before = file(`${CORE}/ports.ts`);
	for (const [name, reason] of [
		['get-widget', /already exports getWidget/],
		['get-widgets', /already declares get/],
		['delete-widget', /use remove-\*/],
		['rename', /verb and a noun/],
		['renameWidget', /kebab-case/]
	] as const)
		expect(() => run('usecase', 'widgets', name)).toThrow(reason);
	expect(() => run('usecase', 'gadgets', 'rename-gadget')).toThrow(/does not exist/);
	expect(file(`${CORE}/ports.ts`)).toBe(before);
});

it('writes a page or an endpoint that calls a real use case', () => {
	const { run, file } = repo();
	const routes = 'apps/web/src/routes';
	expect(run('route', '(shop)/stock-levels/[id]')).toEqual([
		`${routes}/(shop)/stock-levels/[id]/+page.server.ts`,
		`${routes}/(shop)/stock-levels/[id]/+page.svelte`
	]);
	const page = `${routes}/(shop)/stock-levels/[id]/+page.svelte`;
	expect(file(page)).toContain('<h1>Stock levels</h1>');
	expect(checkSvelte(page, file(page))).toEqual([]);
	expect(run('route', 'api/widgets', '--endpoint')).toEqual([`${routes}/api/widgets/+server.ts`]);
	expect(file(`${routes}/api/widgets/+server.ts`)).toContain(
		'export const GET = endpoint(({ health }) => checkHealth(health));'
	);
	expect(() => run('route', 'api/widgets', '--endpoint')).toThrow(/refusing to overwrite/);
	for (const path of ['../widgets', '/widgets', 'Widgets', '[id]'])
		expect(() => run('route', path)).toThrow(/route path|plain segment/);
});

it('implements the methods the port has, and refuses a port or a domain it cannot read', () => {
	const { root, run, file } = repo();
	run('feature', 'widgets');
	run('usecase', 'widgets', 'rename-widget');
	const domain = `${CORE}/domain.ts`;
	const plain = file(domain);
	apply(root, {
		files: {},
		edits: { [domain]: plain.replace('name: string', 'tags: string[]') },
		next: []
	});
	expect(() => run('adapter', 'inventory-api', 'widgets')).toThrow(/"tags: string\[\];" of Widget/);
	apply(root, { files: {}, edits: { [domain]: plain }, next: [] });
	run('adapter', 'inventory-api', 'widgets');
	const code = file(`${ADAPTER}.ts`);
	expect(code).toContain('export function inventoryApi(base: URL): WidgetStore {');
	expect(code).toMatch(/await call\('PATCH', `\/widgets\/.*, changes\)/);
	expect(code).not.toContain('DELETE');
	expect(() => run('adapter', 'inventory-api', 'widgets')).toThrow(/refusing to overwrite/);
	expect(run('adapter', 'stock-file', 'widgets')).toEqual([
		'packages/adapters/src/stock-file/stock-file.ts',
		'packages/adapters/src/stock-file/stock-file.spec.ts'
	]);
	const ports = `${CORE}/ports.ts`;
	const reshaped = file(ports).replace('get(id: string)', 'get(id: string, at: Date)');
	apply(root, { files: {}, edits: { [ports]: reshaped }, next: [] });
	expect(() => run('adapter', 'other-api', 'widgets')).toThrow(/get in .* was shaped by hand/);
});

it('generates code that type-checks and breaks no invariant', () => {
	const { root, run } = repo();
	const written = new Set(run('feature', 'widgets'));
	for (const name of USE_CASES) run('usecase', 'widgets', name);
	for (const args of [
		['adapter', 'inventory-api', 'widgets'],
		['feature', 'billing']
	])
		for (const path of run(...args)) written.add(path);
	const sources = [...written].filter((path) => path.endsWith('.ts'));
	expect(typeErrors(root, sources)).toEqual([]);
	run('route', 'widgets');
	run('route', 'api/widgets', '--endpoint');
	const ctx = context(root);
	for (const name of CODE_RULES) expect(RULES[name]?.(ctx), name).toEqual([]);
}, 60_000);

it('derives the entity from a plural and keeps a mass noun', () => {
	const entity = (name: string) => feature(name).entity.kebab;
	expect(
		['widgets', 'policies', 'addresses', 'statuses', 'sign-ins', 'billing', 'access', 'status'].map(
			entity
		)
	).toEqual(['widget', 'policy', 'address', 'status', 'sign-in', 'billing', 'access', 'status']);
	expect(() => feature('Widgets')).toThrow(/kebab-case/);
});

it('merges an import into the existing one and turns a type-only import into a mixed one', () => {
	const code =
		"import type { Widget } from './domain';\nimport { z } from 'zod';\n\nconst a = 1;\n";
	expect(ensureImport(code, './domain', ['MAX'])).toContain(
		"import { type Widget, MAX } from './domain';"
	);
	expect(ensureImport(code, 'zod', ['z'])).toBe(code);
	expect(ensureImport(code, './ports', ['type WidgetPorts'])).toContain(
		"import { z } from 'zod';\nimport type { WidgetPorts } from './ports';\n\nconst a = 1;"
	);
});

it('refuses an unknown kind, a missing or an extra argument and a misplaced flag', () => {
	const { run } = repo();
	for (const args of [
		[],
		['feature'],
		['page', 'x'],
		['route', 'a', 'b'],
		['feature', 'a', '--endpoint']
	])
		expect(() => run(...args)).toThrow(/usage:/);
});
