import { describe, expect, it } from 'vitest';
import type { Rule } from './lib/context';
import { AllowList } from './lib/report';
import { tempRepo } from './lib/temp-repo';
import {
	barrelRule,
	configCommentsRule,
	configsTsRule,
	dashRule,
	handleErrorRule,
	lockfileRule,
	pinsRule,
	selfFetchRule
} from './repo-rules';

const run = (rule: Rule, files: Record<string, string>) =>
	rule(tempRepo(files))
		.map((v) => (v.line > 0 ? `${v.file}:${v.line}` : v.file))
		.toSorted();

const SHA = 'b'.repeat(40);
const DIGEST = `sha256:${'c'.repeat(64)}`;

describe('repository rules', () => {
	it.each<[string, Rule, Record<string, string>, string[], Record<string, string>]>([
		[
			'lockfile',
			lockfileRule,
			{ 'bun.lock': '{\n  "lockfileVersion": 2,\n}' },
			['bun.lock'],
			{ 'bun.lock': '{\n  "lockfileVersion": 1,\n}' }
		],
		[
			'barrels',
			barrelRule,
			{ 'packages/ui/src/forms/index.ts': "export * from './a';" },
			['packages/ui/src/forms/index.ts'],
			{ 'packages/ui/src/forms/field.ts': 'export const a = 1;' }
		],
		[
			'self-fetch',
			selfFetchRule,
			{
				'apps/web/src/routes/+page.ts': "export const load = ({ fetch }) => fetch('/api/x');",
				'apps/web/src/routes/a/+layout.server.ts': 'export const load = () => fetch(`/api/x`);'
			},
			['apps/web/src/routes/+page.ts', 'apps/web/src/routes/a/+layout.server.ts'],
			{
				'apps/web/src/routes/+page.ts': 'export const load = ({ fetch }) => fetch(url);',
				'apps/web/src/routes/+page.svelte': "<script>fetch('/api/x');</script>"
			}
		],
		[
			'dashes',
			dashRule,
			{
				'packages/ui/src/a.ts': "export const a =\n\t'x \u2014 y';",
				'docs/a.md': 'a \u2013 b',
				'.github/workflows/ci.yml': 'name: a \u2014 b'
			},
			['.github/workflows/ci.yml:1', 'docs/a.md:1', 'packages/ui/src/a.ts:2'],
			{ 'packages/ui/src/a.ts': "export const a = 'x - y';", 'a.png': '\u2014' }
		],
		[
			'config comments',
			configCommentsRule,
			{
				'tsconfig.json': '{ // strict\n}',
				'.github/ci.yml': 'on: push # main',
				'deploy/Dockerfile': 'FROM scratch\n# why\n',
				'.gitignore': '# build output\n',
				'mise.toml': '[tools]\n# why\n'
			},
			['.github/ci.yml:1', '.gitignore:1', 'deploy/Dockerfile:2', 'mise.toml:2', 'tsconfig.json:1'],
			{
				'tsconfig.json': '{ "a": "http://x", "b": "src/*" }',
				'.github/ci.yml': `on: 'push # main'\nrun: echo "\${#a}"`,
				'.github/setup.sh': '#!/bin/sh\necho a',
				'.agents/skills/a/b.yml': '# sample'
			}
		],
		[
			'pins: Dockerfile FROM',
			pinsRule,
			{ 'deploy/Dockerfile': 'FROM oven/bun:1.4 AS build\nFROM build\n' },
			['deploy/Dockerfile:1'],
			{
				'deploy/Dockerfile': `FROM --platform=$BUILDPLATFORM oven/bun:1.4@${DIGEST} AS build\nFROM build\nFROM \${BASE}\nFROM scratch\n`
			}
		],
		[
			'pins: workflow uses and service image',
			pinsRule,
			{
				'.github/workflows/ci.yml': '      - uses: actions/checkout@v4\n',
				'compose.yaml': '    image: postgres:17\n'
			},
			['.github/workflows/ci.yml:1', 'compose.yaml:1'],
			{
				'.github/workflows/ci.yml': `      - uses: actions/checkout@${SHA}\n      - uses: ./.github/actions/setup\n`,
				'compose.yaml': `    image: postgres:17@${DIGEST}\n    image: \${APP_IMAGE:?}\n`
			}
		],
		[
			'pins: the image a build action pulls',
			pinsRule,
			{
				'.github/workflows/ci.yml': `      - uses: docker/setup-buildx-action@${SHA}\n        with:\n          cache-binary: false\n      - run: echo x@${DIGEST}\n`
			},
			['.github/workflows/ci.yml:1'],
			{
				'.github/workflows/ci.yml': `      - uses: docker/setup-buildx-action@${SHA}\n        with:\n          driver-opts: image=moby/buildkit@${DIGEST}\n`
			}
		],
		[
			'configs-ts',
			configsTsRule,
			{
				'apps/web/vite.config.mjs': 'export default {};',
				'.dependency-cruiser.cjs': '',
				'scripts/x.mjs': ''
			},
			['.dependency-cruiser.cjs', 'apps/web/vite.config.mjs', 'scripts/x.mjs'],
			{
				'apps/web/vite.config.ts': 'export default {};',
				'.dependency-cruiser.ts': '',
				'apps/web/src/a.js': ''
			}
		],
		[
			'handle-error',
			handleErrorRule,
			{ 'apps/web/src/hooks.server.ts': 'export const handle = sequence();' },
			['apps/web/src/hooks.server.ts'],
			{
				'apps/web/src/hooks.server.ts': 'export const handleError = () => ({});',
				'apps/docs/src/hooks.server.ts': "import { handleError } from 'x';\nexport { handleError };"
			}
		]
	])('%s flags the failing fixture and passes the fixed one', (_, rule, bad, flagged, good) => {
		expect(run(rule, bad)).toEqual(flagged);
		expect(run(rule, good)).toEqual([]);
	});

	it('reports an allow-list entry that suppresses nothing', () => {
		const list = new AllowList('scripts/x.ts', 'x', { a: 'used', b: 'stale' });
		expect(list.has('a')).toBe(true);
		expect(list.unused()).toEqual([
			{
				file: 'scripts/x.ts',
				line: 0,
				msg: 'allow-list entry "b" suppresses nothing: delete it'
			}
		]);
	});
});
