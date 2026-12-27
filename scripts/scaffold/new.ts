import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { adapterPlan } from './adapter';
import { featurePlan } from './feature';
import { routePlan } from './route';
import { apply, type Plan } from './text';
import { useCasePlan } from './usecase';

const USAGE = `usage:
  bun run feature:new <feature>                a plural or a mass noun, like widgets or billing
  bun run usecase:new <feature> <verb-noun>    like widgets rename-widget
  bun run route:new <path> [--endpoint]        like widgets/[id]
  bun run adapter:new <service> <feature>      like inventory-api widgets`;

export function planFor(root: string, args: string[]): Plan {
	const { positionals, values } = parseArgs({
		args,
		allowPositionals: true,
		options: { endpoint: { type: 'boolean', default: false } }
	});
	const [kind, first, second, ...rest] = positionals;
	if (first === undefined || rest.length > 0 || (values.endpoint && kind !== 'route'))
		throw new Error(USAGE);
	if (second === undefined) {
		if (kind === 'feature') return featurePlan(root, first);
		if (kind === 'route') return routePlan(first, values.endpoint);
	} else {
		if (kind === 'usecase') return useCasePlan(root, first, second);
		if (kind === 'adapter') return adapterPlan(root, first, second);
	}
	throw new Error(USAGE);
}

function main(root: string): void {
	const plan = planFor(root, process.argv.slice(2));
	const written = apply(root, plan);
	const fmt = Bun.spawnSync(['bun', 'fmt', ...written], {
		cwd: root,
		stdio: ['inherit', 'inherit', 'inherit']
	});
	if (fmt.exitCode !== 0) throw new Error('bun fmt failed on the generated files');
	console.log(written.join('\n'));
	console.log(`\nnext:\n${plan.next.map((step) => `  - ${step}`).join('\n')}`);
}

if (import.meta.main)
	try {
		main(fileURLToPath(new URL('../../', import.meta.url)));
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
