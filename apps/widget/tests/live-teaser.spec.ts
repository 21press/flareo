// Opt-in, read-only: the teaser on the live page (FLAREO_LIVE=1 FLAREO_LIVE_URL=<site>). Nothing is installed. With FLAREO_TAG=after the
// test browser serves the local build in place of the site's widget files (request interception), as with the
// consent check. Shots: <FLAREO_SHOTS>/live-teaser-<tag>-<project>-<step>.png
import { expect, test, type Page } from '@playwright/test';

const SITE = process.env.FLAREO_LIVE_URL || ''; // a live site running the plugin, e.g. https://example.com/
const shots = process.env.FLAREO_SHOTS;
const tag = process.env.FLAREO_TAG || 'before';
test.skip(!process.env.FLAREO_LIVE || !SITE, 'FLAREO_LIVE and FLAREO_LIVE_URL not set');

async function useLocalBuild(page: Page, baseURL: string) {
	await page.route('**/plugins/flareo/build/widget/*.js*', async (route) => {
		const file = new URL(route.request().url()).pathname.split('/').pop()!;
		const res = await route.fetch({ url: `${baseURL}/build/widget/${file}` });
		await route.fulfill({ response: res });
	});
}

const metrics = (page: Page) =>
	page.evaluate(() => {
		const sr = document.querySelector('flareo-chat')?.shadowRoot;
		const t = sr?.querySelector('.flareo-teaser') as HTMLElement | null;
		const l = sr?.querySelector('.flareo-launcher') as HTMLElement | null;
		if (!t || !l) return null;
		const tr = t.getBoundingClientRect();
		const lr = l.getBoundingClientRect();
		return { visible: !t.hidden && tr.width > 0, teaserBg: getComputedStyle(t).backgroundColor, launcherBg: getComputedStyle(l).backgroundColor, teaser: tr.toJSON(), launcher: lr.toJSON(), vh: innerHeight };
	});

test('live teaser @mobile', async ({ page, baseURL }, info) => {
	test.setTimeout(60_000);
	if (tag === 'after') await useLocalBuild(page, baseURL!);
	await page.goto(SITE, { waitUntil: 'load' });
	await expect(page.locator('flareo-chat .flareo-launcher')).toBeVisible();
	await page.waitForTimeout(4200); // past the 3 s greeting
	const withCard = await metrics(page);
	console.log(tag, info.project.name, 'with cookie card:', JSON.stringify(withCard));
	if (shots) await page.screenshot({ path: `${shots}/live-teaser-${tag}-${info.project.name}-dark-card.png` });
	const card = page.locator('.consent');
	if (await card.isVisible()) await card.getByRole('button', { name: 'Decline' }).click();
	await page.waitForTimeout(4200);
	console.log(tag, info.project.name, 'card gone:', JSON.stringify(await metrics(page)));
	if (shots) await page.screenshot({ path: `${shots}/live-teaser-${tag}-${info.project.name}-dark.png` });
	await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
	await page.waitForTimeout(600);
	console.log(tag, info.project.name, 'light:', JSON.stringify(await metrics(page)));
	if (shots) await page.screenshot({ path: `${shots}/live-teaser-${tag}-${info.project.name}-light.png` });
});

test('live §8.6: teaser chat line, home rows, Rio chat with intro @mobile', async ({ page, baseURL }, info) => {
	test.skip(tag === 'before', 'after-only');
	test.setTimeout(60_000);
	await useLocalBuild(page, baseURL!);
	await page.goto(SITE, { waitUntil: 'load' });
	const card = page.locator('.consent');
	if (await card.isVisible().catch(() => false)) await card.getByRole('button', { name: 'Decline' }).click();
	await expect(page.locator('flareo-chat .flareo-teaser')).toBeVisible({ timeout: 6000 });
	for (const scheme of ['dark', 'light']) {
		await page.evaluate((s) => document.documentElement.setAttribute('data-theme', s), scheme);
		await page.waitForTimeout(500);
		if (shots) await page.screenshot({ path: `${shots}/face-${tag}-${info.project.name}-teaser-${scheme}.png` });
	}
	await page.locator('.flareo-teaser__open').click();
	await expect(page.locator('.flareo-option--bot')).toBeVisible();
	await page.mouse.move(0, 0);
	for (const scheme of ['dark', 'light']) {
		await page.evaluate((s) => document.documentElement.setAttribute('data-theme', s), scheme);
		await page.waitForTimeout(400);
		if (shots) await page.screenshot({ path: `${shots}/face-${tag}-${info.project.name}-home-${scheme}.png` });
	}
	await page.locator('.flareo-option--bot').click();
	await expect(page.locator('.flareo-log .flareo-msg--intro')).toBeVisible();
	for (const scheme of ['dark', 'light']) {
		await page.evaluate((s) => document.documentElement.setAttribute('data-theme', s), scheme);
		await page.waitForTimeout(400);
		if (shots) await page.screenshot({ path: `${shots}/face-${tag}-${info.project.name}-chat-${scheme}.png` });
	}
});

// v1.12.2: the Continue card with a long question. The transcript is seeded in this tab's sessionStorage, so no
// question is sent to the site's AI and nothing is stored there.
test('live v1.12.2: Continue card, long question on one line @mobile', async ({ page, baseURL }, info) => {
	test.skip(tag === 'before', 'after-only');
	test.setTimeout(60_000);
	await useLocalBuild(page, baseURL!);
	const q = 'How do I change the footer layout on archive pages without touching the templates, keep the sidebar on the right, and still let editors pick a different footer per category from the block editor?';
	await page.addInitScript((q) => {
		if (sessionStorage.getItem('flareo:chat')) return;
		sessionStorage.setItem('flareo:visit', JSON.stringify({ teaser: 'done' }));
		sessionStorage.setItem('flareo:chat', JSON.stringify({ messages: [{ id: 'l1', sender: 'visitor', body: q }, { id: 'l2', sender: 'ai', body: 'Use a footer template part per category.' }], view: 'home' }));
	}, q);
	await page.goto(SITE, { waitUntil: 'load' });
	const consent = page.locator('.consent');
	if (await consent.isVisible().catch(() => false)) await consent.getByRole('button', { name: 'Decline' }).click();
	await page.locator('flareo-chat .flareo-launcher').click();
	const card = page.locator('.flareo-option--continue');
	await expect(card).toBeVisible();
	await expect(card).toHaveAccessibleName(`Continue with Rio: ${q}`);
	const m = await card.locator('.flareo-option__desc').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
	expect(m.scroll).toBeGreaterThan(m.client);
	await page.mouse.move(0, 0);
	for (const scheme of ['dark', 'light']) {
		await page.evaluate((s) => document.documentElement.setAttribute('data-theme', s), scheme);
		await page.waitForTimeout(400);
		if (shots) await page.screenshot({ path: `${shots}/continue-after-${info.project.name}-home-${scheme}.png` });
	}
});

// v1.13: the three home states (fresh, AI conversation, handed off). Each transcript is seeded in this tab's
// sessionStorage: nothing is sent to the site's AI and nothing is stored there.
for (const state of ['fresh', 'ai', 'handedoff'] as const) {
	test(`live v1.13 home: ${state} @mobile`, async ({ page, baseURL }, info) => {
		test.skip(tag === 'before', 'after-only');
		test.setTimeout(60_000);
		await useLocalBuild(page, baseURL!);
		const q = 'How do I change the footer layout on archive pages without touching the templates, and keep the sidebar?';
		await page.addInitScript(([q, state]) => {
			if (sessionStorage.getItem('flareo:visit')) return;
			sessionStorage.setItem('flareo:visit', JSON.stringify({ teaser: 'done' }));
			if (state === 'fresh') return;
			const messages = [{ id: 'l1', sender: 'visitor', body: q }, { id: 'l2', sender: 'ai', body: 'Use a footer template part per category.' }];
			sessionStorage.setItem('flareo:chat', JSON.stringify({ messages, view: 'home', ...(state === 'handedoff' ? { sent: { email: 'sam@example.com' } } : {}) }));
		}, [q, state]);
		await page.goto(SITE, { waitUntil: 'load' });
		const consent = page.locator('.consent');
		if (await consent.isVisible().catch(() => false)) await consent.getByRole('button', { name: 'Decline' }).click();
		await page.locator('flareo-chat .flareo-launcher').click();
		const cards = page.locator('#flareo-panel .flareo-body--home .flareo-option');
		await expect(cards).toHaveCount(2);
		const titles = await page.locator('#flareo-panel .flareo-option__title').allTextContents();
		expect(titles).toEqual(state === 'fresh' ? ['Talk to a human', 'Talk to Rio'] : state === 'ai' ? ['Talk to a human', 'Continue with Rio'] : ['Continue with the team', 'Talk to Rio']);
		await page.mouse.move(0, 0);
		for (const scheme of ['dark', 'light']) {
			await page.evaluate((s) => document.documentElement.setAttribute('data-theme', s), scheme);
			await page.waitForTimeout(400);
			if (shots) await page.screenshot({ path: `${shots}/home-v113-${state}-${info.project.name}-${scheme}.png` });
		}
	});
}
