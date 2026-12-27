import { z } from 'zod';
import type { Ctx } from './lib/context';
import type { Violation } from './lib/report';

const WORKFLOWS = '.github/workflows';

const CACHES: Readonly<Record<string, readonly [input: string, off: string] | null>> = {
	'actions/cache': null,
	'actions/cache/restore': null,
	'oven-sh/setup-bun': ['no-cache', 'true'],
	'docker/setup-qemu-action': ['cache-image', 'false'],
	'docker/setup-buildx-action': ['cache-binary', 'false'],
	'aquasecurity/trivy-action': ['cache', 'false']
};
const GHA_CACHE = 'type=gha';
const SECRET = /\$\{\{[^}]*\bsecrets\b(?!\.GITHUB_TOKEN\b)/;
const REPO_CODE = /(?:^|[\s;&|("'])(?:bunx?|npx?|npm|node|make)(?=\s)|(?:^|[;&|(])\s*\.\/\w/m;
// All a run script may interpolate: any other expression can carry text a stranger wrote.
const UNTRUSTED =
	/\$\{\{(?!\s*(?:github\.(?:sha|run_id|run_number|run_attempt|repository|workspace)|(?:runner|matrix)\.[\w-]+)\s*\}\})/;

const permissionsSchema = z.union([z.string(), z.record(z.string(), z.string())]);
const stepSchema = z.looseObject({
	if: z.union([z.string(), z.boolean()]).optional(),
	uses: z.string().optional(),
	run: z.string().optional(),
	with: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional()
});
const jobSchema = z.looseObject({
	uses: z.string().optional(),
	permissions: permissionsSchema.nullish(),
	'timeout-minutes': z.union([z.number(), z.string()]).optional(),
	steps: z.array(stepSchema).default([])
});
const workflowSchema = z.looseObject({
	env: z.unknown().optional(),
	permissions: permissionsSchema.nullish(),
	jobs: z.record(z.string(), jobSchema)
});
const actionSchema = z.looseObject({
	inputs: z.record(z.string(), z.looseObject({ default: z.unknown().optional() })).default({}),
	runs: z.looseObject({ steps: z.array(stepSchema).default([]) })
});

type Step = z.infer<typeof stepSchema>;
type Job = z.infer<typeof jobSchema>;
type Workflow = z.infer<typeof workflowSchema>;

// Without a permissions block the token gets the repository default, which may write.
const mayWrite = (permissions: Workflow['permissions']) =>
	permissions == null ||
	(typeof permissions === 'string'
		? permissions === 'write-all'
		: Object.values(permissions).includes('write'));

function evaluated(text: string, inputs: ReadonlyMap<string, string>): string {
	const [, name = '', operator, literal] =
		/^(?:\$\{\{ )?inputs\.([\w-]+)(?: ([!=])= '([^']*)')?(?: \}\})?$/.exec(text) ?? [];
	const value = inputs.get(name);
	if (value === undefined) return text;
	return operator === undefined ? value : String((value === literal) === (operator === '='));
}

function inlined({ files }: Ctx, step: Step): Step[] {
	const path = `${step.uses?.replace(/^\.\//, '')}/action.yml`;
	if (step.uses?.startsWith('./') !== true || !files.has(path)) return [step];
	const action = actionSchema.parse(Bun.YAML.parse(files.read(path)));
	const inputs = new Map(
		Object.entries(action.inputs).map(([name, input]) => [
			name,
			String(step.with?.[name] ?? input.default)
		])
	);
	return action.runs.steps
		.map((inner) => ({
			...inner,
			if: evaluated(String(inner.if ?? true), inputs),
			with: Object.fromEntries(
				Object.entries(inner.with ?? {}).map(([k, v]) => [k, evaluated(String(v), inputs)])
			)
		}))
		.filter((inner) => inner.if !== 'false');
}

function restoresCache(step: Step): boolean {
	const off = CACHES[step.uses?.split('@')[0] ?? ''];
	if (off === undefined) return JSON.stringify(step).includes(GHA_CACHE);
	return off === null || String(step.with?.[off[0]]) !== off[1];
}

const keepsToken = (step: Step) =>
	step.uses?.startsWith('actions/checkout@') === true &&
	String(step.with?.['persist-credentials']) !== 'false';

function jobProblems(ctx: Ctx, workflow: Workflow, job: Job): string[] {
	const steps = job.steps.flatMap((step) => inlined(ctx, step));
	const holdsSecret =
		mayWrite(job.permissions ?? workflow.permissions) ||
		SECRET.test(JSON.stringify([workflow.env, job]));
	const problems: string[] = [];
	if (job.uses === undefined && job['timeout-minutes'] === undefined)
		problems.push('has no timeout-minutes: a stuck job runs for six hours');
	if (steps.some(keepsToken))
		problems.push('leaves its token on disk: check out with persist-credentials: false');
	if (steps.some((step) => UNTRUSTED.test(`${step.run ?? ''}\n${step.with?.['script'] ?? ''}`)))
		problems.push('writes an expression into a script that runs it: pass it through env');
	if (holdsSecret && steps.some(restoresCache))
		problems.push(
			'restores a shared cache beside a write token or a secret: drop it, or turn off the default of the action'
		);
	if (holdsSecret && steps.some((step) => REPO_CODE.test(step.run ?? '')))
		problems.push(
			'runs repository or dependency code beside a write token or a secret: do it in a job without them and pass the result as an artifact'
		);
	return problems;
}

export function workflowTrustRule(ctx: Ctx): Violation[] {
	return ctx.files.under(WORKFLOWS, '.yml', '.yaml').flatMap((file) => {
		const code = ctx.files.read(file);
		const workflow = workflowSchema.parse(Bun.YAML.parse(code));
		const lines = code.split('\n');
		const found = Object.entries(workflow.jobs).flatMap(([name, job]) =>
			jobProblems(ctx, workflow, job).map((problem) => ({
				file,
				line: lines.findIndex((line) => line.trimEnd() === `  ${name}:`) + 1,
				msg: `job ${name} ${problem}`
			}))
		);
		if (workflow.permissions == null || typeof workflow.permissions === 'string')
			found.unshift({
				file,
				line: 1,
				msg: 'names no permissions: add a block at the top, such as contents: read, since the default may write'
			});
		return found;
	});
}
