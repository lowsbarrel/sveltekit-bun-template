import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.js';

export default defineConfig(
	mergeConfig(viteConfig, {
		root: import.meta.dirname,
		test: {
			name: 'web',
			environment: 'node',
			include: ['src/**/*.spec.ts'],
			setupFiles: ['../../scripts/testing/vitest-setup.ts'],
			expect: { requireAssertions: true },
			clearMocks: true,
			restoreMocks: true,
			unstubGlobals: true,
			unstubEnvs: true
		}
	})
);
