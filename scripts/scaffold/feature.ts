import { feature, zodEdit, type Feature, type Plan } from './text';
import { withUseCase, type FeatureFiles } from './usecase';

const skeleton = ({ entity: e, plural: p }: Feature): FeatureFiles => ({
	ports: `import type { ${e.pascal} } from './domain';

export interface ${e.pascal}Store {
}

export interface ${e.pascal}Ports {
	${p.camel}: ${e.pascal}Store;
}
`,
	validation: '',
	service: '',
	testing: `import type { ${e.pascal} } from './domain';
import type { ${e.pascal}Ports } from './ports';

export const ${e.upper}: ${e.pascal} = {
	id: '11111111-1111-4111-8111-111111111111',
	name: 'Blue'
};

export function ${e.camel}Ports(rows: ${e.pascal}[] = [{ ...${e.upper} }]): ${e.pascal}Ports {
	return {
		${p.camel}: {
		}
	};
}
`,
	'service.spec': ''
});

export function featurePlan(root: string, name: string): Plan {
	const f = feature(name);
	const { entity: e, plural: p, dir } = f;
	const files = withUseCase(f, skeleton(f), `get-${e.kebab}`);
	const edits = zodEdit(root, 'core');
	return {
		files: {
			[`${dir}/domain.ts`]: `export interface ${e.pascal} {\n\tid: string;\n\tname: string;\n}\n`,
			...Object.fromEntries(
				Object.entries(files).map(([file, code]) => [`${dir}/${file}.ts`, code])
			)
		},
		edits,
		next: [
			...(Object.keys(edits).length > 0 ? ['install zod where it was added: bun install'] : []),
			`shape ${e.pascal} in ${dir}/domain.ts`,
			`add use cases: bun run usecase:new ${name} <verb-noun>`,
			`implement ${e.pascal}Store: bun run adapter:new <service> ${name}`,
			`wire ${p.camel} in apps/web/src/lib/server/container.ts`,
			'refresh the catalog: bun run catalog'
		]
	};
}
