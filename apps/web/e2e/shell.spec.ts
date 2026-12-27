import { expect, expectSound, test } from './guards';

test('the home page is sound and its skip link moves the focus', async ({ page }) => {
	await page.goto('/');
	await expectSound(page);
	await page.keyboard.press('Tab');
	const skip = page.getByRole('link', { name: 'Skip to content' });
	await expect(skip).toBeFocused();
	await skip.press('Enter');
	await expect(page.getByRole('main')).toBeFocused();
});

test('an unknown address gets a page that leads back', async ({ page, faults }) => {
	const response = await page.goto('/nowhere');
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
	await expectSound(page);
	expect(faults.splice(0)).toEqual([expect.stringContaining('404')]);
	await page.getByRole('link', { name: 'Go to the home page' }).click();
	await expect(page).toHaveURL('/');
});

test('every answer carries its security headers and its reference', async ({ request }) => {
	const headers = (await request.get('/')).headers();
	expect(headers).toMatchObject({
		'x-content-type-options': 'nosniff',
		'x-frame-options': 'DENY',
		'cache-control': 'private, no-store',
		'x-request-id': expect.stringMatching(/^[\da-f]{32}$/)
	});
	expect(headers['content-security-policy']).toContain("script-src 'self' 'nonce-");
});

test('health answers, and a form from another site is refused', async ({ request }) => {
	const health = await request.get('/api/health');
	expect(health.status()).toBe(200);
	expect(await health.json()).toEqual({ status: 'ok' });
	const forged = await request.post('/', {
		headers: { origin: 'https://evil.example' },
		form: { title: 'x' }
	});
	expect(forged.status()).toBe(403);
});
