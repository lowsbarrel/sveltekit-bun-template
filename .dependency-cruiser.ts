import type { IConfiguration } from 'dependency-cruiser';

const CORE = '^packages/core/src/';
const FEATURE = `${CORE}.+/`;
const TEST_SUPPORT = '(^|/)[\\w.-]*(testing|\\.spec)\\.ts$';
const PURE_ERRORS = '^packages/errors/src/(?!http)';
const ZOD = '(^|/)node_modules/zod/';
const VITEST = '(^|/)node_modules/vitest/';
const files = (...names: string[]) => `${FEATURE}(${names.join('|')})\\.ts$`;

export default {
	forbidden: [
		// A Svelte component imports itself to render recursively; any longer cycle still fails.
		{
			name: 'no-circular',
			severity: 'error',
			from: { path: '(.+)' },
			to: { circular: true, pathNot: '^$1$' }
		},
		{
			name: 'not-to-unresolvable',
			severity: 'error',
			from: {},
			to: {
				couldNotResolve: true,
				pathNot: ['^\\$app(/|$)', '^\\./\\$types$', '^bun$', '^svelte/elements$']
			}
		},
		{
			name: 'errors-are-pure',
			severity: 'error',
			from: { path: PURE_ERRORS, pathNot: TEST_SUPPORT },
			to: { pathNot: [PURE_ERRORS, ZOD] }
		},
		{
			name: 'domain-is-pure',
			severity: 'error',
			from: { path: files('domain') },
			to: { pathNot: [files('domain'), PURE_ERRORS] }
		},
		{
			name: 'ports-see-only-domain',
			severity: 'error',
			from: { path: files('ports') },
			to: { pathNot: [files('domain', 'ports'), PURE_ERRORS] }
		},
		{
			name: 'validation-sees-only-domain-and-zod',
			severity: 'error',
			from: { path: files('validation') },
			to: { pathNot: [files('domain', 'validation'), PURE_ERRORS, ZOD] }
		},
		{
			name: 'service-sees-only-its-hexagon',
			severity: 'error',
			from: { path: files('service') },
			to: { pathNot: [files('domain', 'ports', 'validation', 'service'), PURE_ERRORS] }
		},
		{
			name: 'feature-modules-see-only-the-hexagon',
			severity: 'error',
			from: {
				path: CORE,
				pathNot: [files('domain', 'ports', 'validation', 'service'), TEST_SUPPORT]
			},
			to: { pathNot: [`${CORE}(?!.*(testing|\\.spec)\\.ts$)`, PURE_ERRORS] }
		},
		{
			name: 'core-sees-only-itself-and-errors',
			severity: 'error',
			from: { path: '^packages/core/' },
			to: { pathNot: ['^packages/core/', PURE_ERRORS, ZOD, VITEST], dependencyTypesNot: ['core'] }
		},
		{
			name: 'core-never-sees-node',
			severity: 'error',
			from: { path: CORE, pathNot: TEST_SUPPORT },
			to: { dependencyTypes: ['core'] }
		},
		{
			name: 'zod-only-in-validation',
			severity: 'error',
			from: {
				path: [CORE, '^apps/[^/]+/src/routes/'],
				pathNot: [files('validation'), TEST_SUPPORT]
			},
			to: { path: ZOD, dependencyTypesNot: ['type-only'] }
		},
		{
			name: 'http-errors-only-in-apps',
			severity: 'error',
			from: { path: '^packages/', pathNot: '^packages/errors/src/http\\.spec\\.ts$' },
			to: { path: '^packages/errors/src/http' }
		},
		{
			name: 'packages-never-see-apps',
			severity: 'error',
			from: { path: '^packages/' },
			to: { path: '^apps/' }
		},
		{
			name: 'adapters-never-see-ui',
			severity: 'error',
			from: { path: '^packages/adapters/' },
			to: { path: '^packages/ui/' }
		},
		{
			name: 'ui-never-sees-core-or-adapters',
			severity: 'error',
			from: { path: '^packages/ui/' },
			to: { path: '^packages/', pathNot: ['^packages/ui/', PURE_ERRORS] }
		},
		{
			name: 'tracing-only-in-its-home',
			severity: 'error',
			from: { pathNot: '^packages/adapters/src/trace/' },
			to: { path: '(^|/)node_modules/@opentelemetry/' }
		},
		{
			name: 'only-container-and-hooks-see-adapters',
			severity: 'error',
			from: {
				path: '^apps/',
				pathNot: '^apps/[^/]+/src/(hooks\\.server|lib/server/container)(\\.spec)?\\.ts$'
			},
			to: { path: '^packages/(?!(core|errors|ui)/)' }
		}
	],
	options: {
		doNotFollow: { path: 'node_modules' },
		exclude: {
			path: ['(^|/)\\.svelte-kit/', '(^|/)\\.svelte-check/', '(^|/)build/', '(^|/)dist/']
		},
		tsPreCompilationDeps: true,
		tsConfig: { fileName: 'tsconfig.json' },
		enhancedResolveOptions: {
			exportsFields: ['exports'],
			conditionNames: ['svelte', 'import', 'default'],
			extensions: ['.ts', '.js', '.svelte']
		}
	}
} satisfies IConfiguration;
