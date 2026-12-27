import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

// Every test fails on what a person would only find in the console.
export const test = base.extend<{ faults: string[] }>({
	faults: [
		async ({ page }, use) => {
			const faults: string[] = [];
			page.on('pageerror', (error) => faults.push(error.message));
			page.on('console', (message) => {
				if (message.type() === 'error') faults.push(message.text());
			});
			await use(faults);
			expect(faults, 'errors in the console').toEqual([]);
		},
		{ auto: true }
	]
});

export async function expectSound(page: Page): Promise<void> {
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		const { violations } = await new AxeBuilder({ page }).analyze();
		expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
	}
	const size = page.viewportSize();
	await page.setViewportSize({ width: 375, height: 812 });
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
		'wider than a phone'
	).toBeLessThanOrEqual(0);
	if (size) await page.setViewportSize(size);
}

export { expect };
