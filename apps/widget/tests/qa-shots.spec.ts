// QA screenshots: a 3-turn chat with doc chips and the notice card, light and dark. FLAREO_SHOTS + FLAREO_TAG required.
import { expect, test } from '@playwright/test';
const shots = process.env.FLAREO_SHOTS;
const tag = process.env.FLAREO_TAG || 'x';
test.skip(!shots, 'FLAREO_SHOTS not set');
test('3-turn chat shots @mobile', async ({ page }, info) => {
	test.setTimeout(90_000);
	await page.goto('/?s=sysfont&bg=none');
	await page.locator('flareo-chat .flareo-launcher').click();
	for (const [q, n] of [['How do I change the header?', 1], ['And the footer?', 2], ['What is the price?', 3]] as const) {
		if (!(await page.locator('#flareo-q').isVisible())) await page.locator('.flareo-option--bot').click();
		await page.locator('#flareo-q').fill(q);
		await page.locator('#flareo-q').press('Enter');
		await expect(page.locator('.flareo-log .flareo-msg--ai:not(.flareo-msg--intro)')).toHaveCount(n);
	}
	await page.mouse.move(0, 0);
	await page.locator('#flareo-q').blur();
	const shoot = async (scheme: string) => {
		await page.evaluate((s) => document.documentElement.setAttribute('data-theme', s), scheme);
		await page.evaluate(() => { const b = document.querySelector('flareo-chat')!.shadowRoot!.querySelector('.flareo-body')!; b.scrollTop = b.scrollHeight - b.clientHeight - 260; });
		await page.waitForTimeout(400);
		await page.screenshot({ path: `${shots}/spacing-${tag}-${info.project.name}-${scheme}.png` });
	};
	await shoot('light');
	await shoot('dark');
	// Home with the Continue card.
	await page.locator('#flareo-panel').getByRole('button', { name: 'Back', exact: true }).click();
	await expect(page.getByRole('button', { name: /^Continue with / })).toBeVisible();
	await page.mouse.move(0, 0);
	if (await page.locator('#flareo-q').count()) await page.locator('#flareo-q').blur(); // no composer on home
	for (const scheme of ['light', 'dark']) {
		await page.evaluate((s) => document.documentElement.setAttribute('data-theme', s), scheme);
		await page.waitForTimeout(400);
		await page.screenshot({ path: `${shots}/continue-card-${tag}-${info.project.name}-${scheme}.png` });
	}
});

test('team row shots @mobile', async ({ page }, info) => {
	await page.goto('/?s=teamfive&bg=none');
	await page.locator('flareo-chat .flareo-launcher').click();
	await expect(page.locator('.flareo-option--human .flareo-team')).toBeVisible();
	await page.mouse.move(0, 0);
	for (const scheme of ['light', 'dark']) {
		await page.evaluate((s) => document.documentElement.setAttribute('data-theme', s), scheme);
		await page.waitForTimeout(500);
		await page.screenshot({ path: `${shots}/team-row-${info.project.name}-${scheme}.png` });
	}
});
