import { defineConfig } from 'vitest/config';

// A push hook run from a linked worktree exports GIT_DIR: a spec's own `git init` would then write to this repository.
for (const name of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX'])
	Reflect.deleteProperty(process.env, name);

export default defineConfig({
	test: {
		expect: { requireAssertions: true },
		projects: [
			'./apps/web/vitest.config.ts',
			{
				test: {
					name: 'node',
					environment: 'node',
					expect: { requireAssertions: true },
					include: ['packages/*/src/**/*.spec.ts', 'scripts/**/*.spec.ts'],
					setupFiles: ['scripts/testing/vitest-setup.ts'],
					clearMocks: true,
					restoreMocks: true,
					unstubGlobals: true,
					unstubEnvs: true,
					server: { deps: { inline: ['zod'] } }
				}
			}
		]
	}
});
