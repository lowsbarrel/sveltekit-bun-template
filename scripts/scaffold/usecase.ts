import { ensureImport, feature, names, read, type Feature, type Plan } from './text';

const FILES = ['ports', 'validation', 'service', 'testing', 'service.spec'] as const;
const RENAMED: Record<string, string> = {
	delete: 'remove',
	load: 'get',
	fetch: 'get',
	find: 'get'
};
const KINDS: Record<string, Kind> = {
	get: 'read',
	read: 'read',
	list: 'list',
	create: 'create',
	remove: 'remove'
};
const UNKNOWN_ID = '22222222-2222-4222-8222-222222222222';

export type FeatureFiles = Record<(typeof FILES)[number], string>;
export type Kind = 'read' | 'list' | 'create' | 'remove' | 'update';

interface Snippets {
	fields: string;
	signature: string;
	returns: string;
	body: string;
	fake: string;
	spec: string;
}

export function methodKind(method: string): Kind {
	return KINDS[/^[a-z]+/.exec(method)?.[0] ?? ''] ?? 'update';
}

export function signatureOf(entity: string, kind: Kind): string {
	return {
		read: `(id: string): Promise<${entity} | null>`,
		list: `(limit: number): Promise<${entity}[]>`,
		create: `(input: { name: string }): Promise<${entity}>`,
		remove: '(id: string): Promise<boolean>',
		update: `(id: string, changes: { name: string }): Promise<${entity} | null>`
	}[kind];
}

function snippets(f: Feature, kind: Kind, name: string, method: string): Snippets {
	const { entity: e, plural: p } = f;
	const call = `ports.${p.camel}.${method}`;
	const notFound = `throw new AppError('not_found', '${e.words} not found');`;
	const refused = (input: string, failure: string) =>
		`await expect(${name}(ports, ${input})).rejects.toMatchObject(${failure});`;
	const unknown = (extra = '') =>
		refused(`{ id: '${UNKNOWN_ID}'${extra} }`, `{ code: 'not_found' }`);
	const rows = `const rows = [{ ...${e.upper} }];
	const ports = ${e.camel}Ports(rows);`;
	const signature = signatureOf(e.pascal, kind);
	switch (kind) {
		case 'read':
			return {
				fields: 'id: z.uuid()',
				signature,
				returns: e.pascal,
				body: `const { id } = parse(${name}Input, input);
	const found = await ${call}(id);
	if (found === null) ${notFound}
	return found;`,
				fake: '(id) => Promise.resolve(rows.find((row) => row.id === id) ?? null)',
				spec: `it('${name} returns one, and refuses an unknown or a malformed id', async () => {
	const ports = ${e.camel}Ports();
	expect(await ${name}(ports, { id: ${e.upper}.id })).toEqual(${e.upper});
	${unknown()}
	${refused(`{ id: 'nope' }`, `{ fields: { id: 'format' } }`)}
});`
			};
		case 'list':
			return {
				fields: 'limit: z.coerce.number().int().min(1).max(100).default(50)',
				signature,
				returns: `${e.pascal}[]`,
				body: `const { limit } = parse(${name}Input, input);
	return ${call}(limit);`,
				fake: '(limit) => Promise.resolve(rows.slice(0, limit))',
				spec: `it('${name} returns at most the limit, and refuses one over the cap', async () => {
	const ports = ${e.camel}Ports([${e.upper}, { ...${e.upper}, id: '${UNKNOWN_ID}' }]);
	expect(await ${name}(ports, {})).toHaveLength(2);
	expect(await ${name}(ports, { limit: '1' })).toEqual([${e.upper}]);
	${refused('{ limit: 101 }', `{ fields: { limit: 'max:100' } }`)}
});`
			};
		case 'create':
			return {
				fields: `name: ${e.camel}Name`,
				signature,
				returns: e.pascal,
				body: `const data = parse(${name}Input, input);
	return ${call}(data);`,
				fake: `(input) => {
				const created = { id: crypto.randomUUID(), ...input };
				rows.push(created);
				return Promise.resolve(created);
			}`,
				spec: `it('${name} stores what it is given, and refuses a blank name', async () => {
	const rows: ${e.pascal}[] = [];
	const ports = ${e.camel}Ports(rows);
	const created = await ${name}(ports, { name: ' Green ' });
	expect(created.name).toBe('Green');
	${refused(`{ name: ' ' }`, `{ fields: { name: 'required' } }`)}
	expect(rows).toEqual([created]);
});`
			};
		case 'remove':
			return {
				fields: 'id: z.uuid()',
				signature,
				returns: 'void',
				body: `const { id } = parse(${name}Input, input);
	if (!(await ${call}(id))) ${notFound}`,
				fake: `(id) => {
				const at = rows.findIndex((row) => row.id === id);
				return Promise.resolve(rows.splice(at, at < 0 ? 0 : 1).length > 0);
			}`,
				spec: `it('${name} erases one, and refuses an unknown id', async () => {
	${rows}
	${unknown()}
	expect(rows).toHaveLength(1);
	await ${name}(ports, { id: ${e.upper}.id });
	expect(rows).toEqual([]);
});`
			};
		default:
			return {
				fields: `id: z.uuid(), name: ${e.camel}Name`,
				signature,
				returns: e.pascal,
				body: `const { id, ...changes } = parse(${name}Input, input);
	const updated = await ${call}(id, changes);
	if (updated === null) ${notFound}
	return updated;`,
				fake: `(id, changes) => {
				const row = rows.find((candidate) => candidate.id === id);
				return Promise.resolve(row === undefined ? null : Object.assign(row, changes));
			}`,
				spec: `it('${name} saves the change, and refuses an unknown id or a blank name', async () => {
	${rows}
	const changed = { ...${e.upper}, name: 'Green' };
	expect(await ${name}(ports, { id: ${e.upper}.id, name: 'Green' })).toEqual(changed);
	${unknown(`, name: 'Red'`)}
	${refused(`{ id: ${e.upper}.id, name: ' ' }`, `{ fields: { name: 'required' } }`)}
	expect(rows).toEqual([changed]);
});`
			};
	}
}

export function withUseCase(f: Feature, files: FeatureFiles, kebab: string): FeatureFiles {
	const { entity: e, plural: p, dir } = f;
	const [verb = '', ...noun] = names(kebab).kebab.split('-');
	if (noun.length === 0) throw new Error(`"${kebab}" is not a verb and a noun, like rename-widget`);
	const renamed = RENAMED[verb];
	if (renamed !== undefined)
		throw new Error(`use cases are never named ${verb}-*: use ${renamed}-*`);
	const { camel: name } = names(kebab);
	const { camel: method } = names(
		kebab.replace(new RegExp(`-(?:${p.kebab}|${e.kebab})(?=-|$)`), '')
	);
	if (new RegExp(`^export (?:async )?function ${name}\\b`, 'm').test(files.service))
		throw new Error(`${dir}/service.ts already exports ${name}`);
	const store = new RegExp(`(export interface ${e.pascal}Store \\{)([\\s\\S]*?)(\\n\\})`);
	const declared = store.exec(files.ports)?.[2];
	if (declared === undefined)
		throw new Error(
			`${dir}/ports.ts has no ${e.pascal}Store interface, as feature:new writes it: add the use case by hand`
		);
	if (new RegExp(`^\\t${method}\\b`, 'm').test(declared))
		throw new Error(`${dir}/ports.ts already declares ${method}: call it from ${name} by hand`);

	const fake = new RegExp(`(\\n\\t\\t${p.camel}: \\{[\\s\\S]*?)(\\n\\t\\t\\})`);
	if (!fake.test(files.testing))
		throw new Error(
			`${dir}/testing.ts has no ${p.camel} fake, as feature:new writes it: add the use case by hand`
		);

	const kind = methodKind(verb);
	const s = snippets(f, kind, name, method);
	const nameSchema = `const ${e.camel}Name = `;
	const needsName = s.fields.includes(`${e.camel}Name`) && !files.validation.includes(nameSchema);
	const validation = ensureImport(files.validation, 'zod', ['z']);

	let service = files.service;
	if (s.body.includes('AppError'))
		service = ensureImport(service, '@template/errors/app-error', ['AppError']);
	service = ensureImport(service, '@template/errors/parse', ['parse']);
	if (kind !== 'remove') service = ensureImport(service, './domain', [`type ${e.pascal}`]);
	service = ensureImport(service, './ports', [`type ${e.pascal}Ports`]);
	service = ensureImport(service, './validation', [`${name}Input`]);

	let spec = ensureImport(files['service.spec'], 'vitest', ['expect', 'it']);
	if (kind === 'create') spec = ensureImport(spec, './domain', [`type ${e.pascal}`]);
	spec = ensureImport(spec, './service', [name]);
	const helpers = kind === 'create' ? [`${e.camel}Ports`] : [e.upper, `${e.camel}Ports`];
	spec = ensureImport(spec, './testing', helpers);

	return {
		ports: files.ports.replace(
			store,
			(_, open: string, body: string, close: string) =>
				`${open}${body}\n\t${method}${s.signature};${close}`
		),
		validation: `${validation}${needsName ? `\n${nameSchema}z.string().trim().min(1).max(160);\n` : ''}
export const ${name}Input = z.object({ ${s.fields} });
`,
		service: `${service}
export async function ${name}(ports: ${e.pascal}Ports, input: unknown): Promise<${s.returns}> {
	${s.body}
}
`,
		testing: files.testing.replace(
			fake,
			(_, methods: string, close: string) =>
				`${methods}${methods.endsWith('{') ? '' : ','}\n\t\t\t${method}: ${s.fake}${close}`
		),
		'service.spec': `${spec}\n${s.spec}\n`
	};
}

export function useCasePlan(root: string, name: string, kebab: string): Plan {
	const f = feature(name);
	const at = (file: string) => `${f.dir}/${file}.ts`;
	const current: FeatureFiles = {
		ports: read(root, at('ports')),
		validation: read(root, at('validation')),
		service: read(root, at('service')),
		testing: read(root, at('testing')),
		'service.spec': read(root, at('service.spec'))
	};
	const updated = withUseCase(f, current, kebab);
	return {
		files: {},
		edits: Object.fromEntries(FILES.map((file) => [at(file), updated[file]])),
		next: [
			`implement the new ${f.entity.pascal}Store method in its adapter (bun run adapter:new <service> ${name} writes the first one)`,
			'call the use case from a route: bun run route:new <path> [--endpoint]',
			'refresh the catalog: bun run catalog'
		]
	};
}
