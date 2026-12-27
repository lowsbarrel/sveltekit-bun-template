import { expect, it } from 'vitest';
import { tempRepo } from './lib/temp-repo';
import { workflowTrustRule } from './workflow-trust';

const SETUP = `
inputs:
  cache:
    default: 'true'
runs:
  using: composite
  steps:
    - uses: oven-sh/setup-bun@a
      with:
        no-cache: \${{ inputs.cache != 'true' }}
    - if: inputs.cache == 'true'
      uses: actions/cache@a
    - run: bun install --frozen-lockfile
`;

const READ_ONLY = 'permissions:\n  contents: read\n';

const messages = (settings: string, steps: string, top = READ_ONLY) =>
	workflowTrustRule(
		tempRepo({
			'.github/actions/setup/action.yml': SETUP,
			'.github/workflows/x.yml': `${top}jobs:\n  a:\n    timeout-minutes: 5\n${settings}    steps:\n${steps}`
		})
	).map(({ line, msg }) => `${line} ${msg.split(' ').slice(0, 4).join(' ')}`);

const WRITES = '    permissions:\n      contents: write\n';
const SECRET = `    env:\n      KEY: \${{ secrets.DEPLOY_KEY }}\n`;
const OWN_TOKEN = `    env:\n      GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}\n`;
const CHECK = '      - run: git diff --check\n';

it('requires permissions named at the top of a workflow', () => {
	expect(messages('', CHECK)).toEqual([]);
	expect(messages('', CHECK, 'permissions: {}\n')).toEqual([]);
	expect(messages('', CHECK, '')).toEqual(['1 names no permissions: add']);
	expect(messages('', CHECK, 'permissions: read-all\n')).toEqual(['1 names no permissions: add']);
});

it('requires a timeout on every job that has steps', () => {
	const ctx = tempRepo({
		'.github/workflows/x.yaml': `${READ_ONLY}jobs:\n  a:\n    steps:\n${CHECK}  b:\n    uses: ./.github/workflows/y.yml\n`
	});
	expect(workflowTrustRule(ctx).map(({ line, msg }) => `${line} ${msg.split(':')[0]}`)).toEqual([
		'4 job a has no timeout-minutes'
	]);
});

it('requires persist-credentials: false on every checkout', () => {
	const checkout = '      - uses: actions/checkout@a\n';
	expect(messages('', checkout)).toEqual(['4 job a leaves its']);
	expect(messages('', `${checkout}        with:\n          persist-credentials: false\n`)).toEqual(
		[]
	);
});

it.each([
	['github.event.pull_request.title', 1],
	['github.head_ref', 1],
	['inputs.tag', 1],
	['steps.build.outputs.name', 1],
	['github.sha || github.head_ref', 1],
	['github.sha', 0],
	['runner.temp', 0],
	['matrix.shard', 0]
])('finds %s in a script to be %i problems', (expression, count) => {
	const value = `\${{ ${expression} }}`;
	const script = `      - uses: actions/github-script@a\n        with:\n          script: f("${value}")\n`;
	expect(messages('', `      - run: echo "${value}"\n`)).toHaveLength(count);
	expect(messages('', script)).toHaveLength(count);
	expect(messages('', `      - run: echo "$V"\n        env:\n          V: ${value}\n`)).toEqual([]);
});

it.each([
	['actions/cache', '      - uses: actions/cache@a\n'],
	['a layer cache', '      - run: docker buildx build --cache-from type=gha .\n'],
	['the default of an action', '      - uses: docker/setup-buildx-action@a\n']
])('flags %s beside a write token or a secret only', (_name, step) => {
	expect(messages(WRITES, step)).toEqual(['4 job a restores a']);
	expect(messages(SECRET, step)).toEqual(['4 job a restores a']);
	expect(messages('', step)).toEqual([]);
	expect(messages(OWN_TOKEN, step)).toEqual([]);
});

it.each(['bun install', 'set -e; bunx --bun vitest', './deploy.sh', 'bun run build'])(
	'flags "%s" beside a write token or a secret only',
	(command) => {
		const step = `      - run: |\n          ${command}\n`;
		expect(messages(WRITES, step)).toEqual(['4 job a runs repository']);
		expect(messages(SECRET, step)).toEqual(['4 job a runs repository']);
		expect(messages('', step)).toEqual([]);
	}
);

it('passes a job that holds a secret, turns every cache off and runs no repository code', () => {
	const steps = `      - uses: docker/setup-buildx-action@a
        with:
          cache-binary: false
      - run: docker build -f ./deploy/Dockerfile --label lock=bun.lock .
`;
	expect(messages(WRITES, steps)).toEqual([]);
});

it('looks inside a local action, with the inputs the job gives it', () => {
	const setup = '      - uses: ./.github/actions/setup\n';
	expect(messages('', setup)).toEqual([]);
	expect(messages(WRITES, setup)).toEqual(['4 job a restores a', '4 job a runs repository']);
	expect(messages(WRITES, `${setup}        with:\n          cache: 'false'\n`)).toEqual([
		'4 job a runs repository'
	]);
});
