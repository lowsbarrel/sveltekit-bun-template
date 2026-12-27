import { jsonClientFiles } from './json-client';
import { feature, names, read, zodEdit, type Feature, type Plan } from './text';
import { methodKind, signatureOf, type Kind } from './usecase';

const SCHEMAS: Record<string, string> = {
	string: 'z.string()',
	number: 'z.number()',
	boolean: 'z.boolean()',
	Date: 'z.coerce.date()'
};

interface Method {
	method: string;
	kind: Kind;
}

function methodsOf(f: Feature, ports: string): Method[] {
	const { pascal } = f.entity;
	const store = new RegExp(`export interface ${pascal}Store \\{([\\s\\S]*?)\\n\\}`).exec(
		ports
	)?.[1];
	if (store === undefined)
		throw new Error(`${f.dir}/ports.ts has no ${pascal}Store interface, as feature:new writes it`);
	// The formatter may wrap a long signature, so only what is not layout is compared.
	const compact = (code: string) => code.replaceAll(/\s|[;,](?=\s*[})])/g, '');
	const methods = [...store.matchAll(/^\t(\w+)([\s\S]*?);$(?!\n\t[\t}])/gm)].map(
		([, method = '', signature = '']) => {
			const kind = methodKind(method);
			if (compact(signature) !== compact(signatureOf(pascal, kind)))
				throw new Error(
					`${method} in ${f.dir}/ports.ts was shaped by hand: write its adapter by hand too`
				);
			return { method, kind };
		}
	);
	if (methods.length === 0) throw new Error(`${pascal}Store declares no method to implement`);
	return methods;
}

function schemaFields(f: Feature, domain: string): string {
	const { pascal } = f.entity;
	const body = new RegExp(`export interface ${pascal} \\{\\n([\\s\\S]*?)\\n\\}`).exec(domain)?.[1];
	if (body === undefined) throw new Error(`${f.dir}/domain.ts declares no ${pascal} interface`);
	return body
		.split('\n')
		.map((line) => {
			const [, field, type = ''] = /^\t(\w+): (\w+);$/.exec(line) ?? [];
			const schema = SCHEMAS[type];
			if (field === undefined || schema === undefined)
				throw new Error(
					`cannot write a schema for "${line.trim()}" of ${pascal}: write the adapter by hand, only ${Object.keys(SCHEMAS).join(', ')} fields are known`
				);
			return `${field}: ${schema}`;
		})
		.join(', ');
}

function adapterCode(f: Feature, service: string, methods: Method[], fields: string): string {
	const { entity: e, plural: p } = f;
	const s = names(service);
	const row = `${e.camel}Schema`;
	const all = `/${p.kebab}`;
	const one = `\`${all}/\${encodeURIComponent(id)}\``;
	const bodies: Record<Kind, string> = {
		read: `async (id) => ${row}.optional().parse(await call('GET', ${one})) ?? null`,
		list: `async (limit) => z.array(${row}).parse(await call('GET', \`${all}?limit=\${limit}\`))`,
		create: `async (input) => ${row}.parse(await call('POST', '${all}', input))`,
		remove: `async (id) => (await call('DELETE', ${one})) !== undefined`,
		update: `async (id, changes) => ${row}.optional().parse(await call('PATCH', ${one}, changes)) ?? null`
	};
	return `import type { ${e.pascal}Store } from '@template/core/${p.kebab}/ports';
import { z } from 'zod';
import { jsonClient } from '../http/json-client';

const ${row} = z.object({ ${fields} });

export function ${s.camel}(base: URL): ${e.pascal}Store {
	const call = jsonClient('${s.words}', base);
	return {
${methods.map(({ method, kind }) => `\t\t${method}: ${bodies[kind]}`).join(',\n')}
	};
}
`;
}

function specCode(f: Feature, service: string, methods: Method[]): string {
	const { entity: e, plural: p } = f;
	const s = names(service);
	const id = `${e.upper}.id`;
	const input = `{ name: ${e.upper}.name }`;
	const args: Record<Kind, string> = {
		read: id,
		list: '2',
		create: input,
		remove: id,
		update: `${id}, ${input}`
	};
	const answers: Record<Kind, string> = {
		read: `[\`GET /${p.kebab}/\${${id}}\`]: () => Response.json(${e.upper})`,
		list: `'GET /${p.kebab}?limit=2': () => Response.json([${e.upper}])`,
		create: `'POST /${p.kebab}': () => Response.json(${e.upper}, { status: 201 })`,
		remove: `[\`DELETE /${p.kebab}/\${${id}}\`]: () => new Response(null, { status: 204 })`,
		update: `[\`PATCH /${p.kebab}/\${${id}}\`]: () => Response.json(${e.upper})`
	};
	const calls = methods.flatMap(({ method, kind }) => {
		const result = kind === 'list' ? `[${e.upper}]` : kind === 'remove' ? 'true' : e.upper;
		const found = `expect(await store.${method}(${args[kind]})).toEqual(${result});`;
		if (kind === 'list' || kind === 'create') return [found];
		const unknown = args[kind].replace(id, "'unknown'");
		return [
			found,
			`expect(await store.${method}(${unknown})).toBe(${kind === 'remove' ? 'false' : 'null'});`
		];
	});
	return `import { ${e.upper} } from '@template/core/${p.kebab}/testing';
import { expect, it } from 'vitest';
import { serveApi } from '../http/testing';
import { ${s.camel} } from './${service}';

it('answers for ${p.words} from ${s.words}', async () => {
	const base = serveApi({
		${[...new Set(methods.map(({ kind }) => answers[kind]))].join(',\n\t\t')}
	});
	const store = ${s.camel}(base);
	${calls.join('\n\t')}
});
`;
}

export function adapterPlan(root: string, service: string, name: string): Plan {
	const f = feature(name);
	const { camel } = names(service);
	const methods = methodsOf(f, read(root, `${f.dir}/ports.ts`));
	const fields = schemaFields(f, read(root, `${f.dir}/domain.ts`));
	const file = `packages/adapters/src/${service}/${service}`;
	const edits = zodEdit(root, 'adapters');
	return {
		files: {
			[`${file}.ts`]: adapterCode(f, service, methods, fields),
			[`${file}.spec.ts`]: specCode(f, service, methods),
			...jsonClientFiles(root)
		},
		edits,
		next: [
			...(Object.keys(edits).length > 0 ? ['install zod where it was added: bun install'] : []),
			`match the paths and the schema in ${file}.ts to the real service`,
			`declare its base URL in apps/web/src/env.ts and wire it in apps/web/src/lib/server/container.ts: ${f.plural.camel}: { ${f.plural.camel}: ${camel}(url) }`,
			'refresh the catalog: bun run catalog'
		]
	};
}
