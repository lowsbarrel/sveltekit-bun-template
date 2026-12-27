import { defineConfig, devices } from '@playwright/test';

const PORT = '4173';
const origin = `http://localhost:${PORT}`;

export default defineConfig({
	testDir: 'e2e',
	forbidOnly: Boolean(process.env['CI']),
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	use: { baseURL: origin, trace: 'retain-on-failure' },
	webServer: {
		command: 'bun run build && bun ./build',
		url: `${origin}/api/health`,
		env: { PORT, ORIGIN: origin },
		reuseExistingServer: !process.env['CI'],
		timeout: 120_000
	}
});
