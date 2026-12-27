import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { cruise } from 'dependency-cruiser';
import { afterAll, expect, it } from 'vitest';
import config from '../.dependency-cruiser';

const baseDir = realpathSync(mkdtempSync(join(tmpdir(), 'template-deps-')));

const to = (...specifiers: string[]) =>
	specifiers.map((path) => `import '${path}';\n`).join('') || 'export const a = 1;\n';

const library = (name: string) => ({
	[`node_modules/${name}/package.json`]: `{ "name": "${name}", "exports": "./index.js" }\n`,
	[`node_modules/${name}/index.js`]: to()
});

const ALLOWED: Record<string, string> = {
	...library('zod'),
	...library('vitest'),
	...library('@opentelemetry/api'),
	'packages/errors/src/app-error.ts': to(),
	'packages/errors/src/parse.ts': to('zod', './app-error'),
	'packages/errors/src/parse.spec.ts': to('vitest', './parse'),
	'packages/errors/src/http.ts': to('./app-error'),
	'packages/errors/src/http.spec.ts': to('vitest', './http'),
	'packages/core/src/notes/domain.ts': to('../../../errors/src/app-error'),
	'packages/core/src/notes/ports.ts': to('./domain'),
	'packages/core/src/notes/validation.ts': to('./domain', 'zod'),
	'packages/core/src/notes/service.ts': to(
		'./domain',
		'./ports',
		'./validation',
		'../tags/service',
		'../../../errors/src/parse'
	),
	'packages/core/src/notes/testing.ts': to('./ports'),
	'packages/core/src/notes/service.spec.ts': to('vitest', 'node:fs', './testing', './service'),
	'packages/core/src/notes/sharing.ts': to('./service', './ports'),
	'packages/core/src/tags/service.ts': to(),
	'packages/db/src/notes.ts': to('../../core/src/notes/ports'),
	'packages/ui/src/theme.ts': to('../../errors/src/app-error'),
	'packages/adapters/src/trace/trace.ts': to('@opentelemetry/api', 'node:fs'),
	'packages/adapters/src/mail/mail.ts': to('../trace/trace', '../../../core/src/notes/ports'),
	'apps/web/src/lib/server/container.ts': to(
		'../../../../../packages/adapters/src/mail/mail',
		'../../../../../packages/db/src/notes'
	),
	'apps/web/src/hooks.server.ts': to('../../../packages/adapters/src/trace/trace'),
	'apps/web/src/routes/+page.server.ts': to(
		'./$types',
		'$app/env',
		'../lib/server/container',
		'../../../../packages/core/src/notes/service',
		'../../../../packages/errors/src/http',
		'../../../../packages/ui/src/theme'
	)
};

const LEAKS: [string, string, string[]][] = [
	['packages/core/src/a/domain.ts', './domain-b', ['domain-is-pure']],
	['packages/core/src/a/domain-b.ts', './domain', ['no-circular']],
	['apps/web/src/gone.ts', '@template/core/gone', ['not-to-unresolvable']],
	['packages/errors/src/leak.ts', 'node:fs', ['errors-are-pure']],
	['packages/core/src/b/domain.ts', './ports', ['domain-is-pure']],
	['packages/core/src/b/ports.ts', './validation', ['ports-see-only-domain']],
	['packages/core/src/b/validation.ts', './service', ['validation-sees-only-domain-and-zod']],
	['packages/core/src/b/service.ts', './testing', ['service-sees-only-its-hexagon']],
	['packages/core/src/b/testing.ts', '../../../db/src/notes', ['core-sees-only-itself-and-errors']],
	['packages/core/src/b/helper.ts', './testing', ['feature-modules-see-only-the-hexagon']],
	[
		'packages/core/src/c/service.ts',
		'../../../adapters/src/mail/mail',
		['core-sees-only-itself-and-errors', 'service-sees-only-its-hexagon']
	],
	[
		'packages/core/src/c/service.spec.ts',
		'../../../adapters/src/mail/mail',
		['core-sees-only-itself-and-errors']
	],
	['packages/core/src/c/domain.ts', 'node:fs', ['core-never-sees-node', 'domain-is-pure']],
	[
		'packages/core/src/d/service.ts',
		'zod',
		['service-sees-only-its-hexagon', 'zod-only-in-validation']
	],
	['apps/web/src/routes/zod/+server.ts', 'zod', ['zod-only-in-validation']],
	['packages/adapters/src/mail/http.ts', '../../../errors/src/http', ['http-errors-only-in-apps']],
	['packages/ui/src/app.ts', '../../../apps/web/src/hooks.server', ['packages-never-see-apps']],
	['packages/adapters/src/mail/ui.ts', '../../../ui/src/theme', ['adapters-never-see-ui']],
	['packages/ui/src/core.ts', '../../core/src/notes/domain', ['ui-never-sees-core-or-adapters']],
	['packages/ui/src/db.ts', '../../db/src/notes', ['ui-never-sees-core-or-adapters']],
	['packages/adapters/src/mail/otel.ts', '@opentelemetry/api', ['tracing-only-in-its-home']],
	[
		'apps/web/src/routes/adapter/+server.ts',
		'../../../../../packages/adapters/src/mail/mail',
		['only-container-and-hooks-see-adapters']
	],
	[
		'apps/web/src/routes/db/+server.ts',
		'../../../../../packages/db/src/notes',
		['only-container-and-hooks-see-adapters']
	]
];

const files = {
	...ALLOWED,
	...Object.fromEntries(LEAKS.map(([path, target]) => [path, to(target)]))
};
for (const [path, content] of Object.entries(files)) {
	mkdirSync(dirname(join(baseDir, path)), { recursive: true });
	writeFileSync(join(baseDir, path), content);
}

afterAll(() => {
	rmSync(baseDir, { recursive: true, force: true });
});

it('refuses each leak with its own rule and nothing else', async () => {
	const { output } = await cruise(['packages', 'apps'], {
		baseDir,
		validate: true,
		ruleSet: { forbidden: config.forbidden },
		tsPreCompilationDeps: true,
		doNotFollow: config.options.doNotFollow,
		enhancedResolveOptions: config.options.enhancedResolveOptions
	});
	if (typeof output === 'string') throw new Error(output);
	const violations = output.summary.violations.map((v) => `${v.from} ${v.rule.name}`);
	expect(violations.toSorted()).toEqual(
		LEAKS.flatMap(([path, , rules]) => rules.map((rule) => `${path} ${rule}`)).toSorted()
	);
	expect(new Set(LEAKS.flatMap(([, , rules]) => rules))).toEqual(
		new Set(config.forbidden.map((rule) => rule.name))
	);
});
