// A6: the p21-flareo/chat block in a real block editor (WordPress Playground, latest WordPress), registered from
// build/block/block.json with register_block_type() as the plugin does. Covers the inserter, the settings, the
// preview, one block per page, and that the saved block parses back valid after a reload.
import { expect, test, type Page } from '@playwright/test';

const NAME = 'p21-flareo/chat';

/** The block editor with the welcome guide off and our block registered. */
async function newPost(page: Page) {
	await page.goto('/wp-admin/post-new.php');
	await page.waitForFunction((n) => (window as any).wp?.blocks?.getBlockType?.(n), NAME, { timeout: 60_000 });
	await page.evaluate(() => {
		const wp = (window as any).wp;
		wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false);
		wp.data.dispatch('core/preferences').set('core', 'fixedToolbar', false);
	});
	await page.keyboard.press('Escape');
}
const canvas = (page: Page) => page.frameLocator('iframe[name="editor-canvas"]');
const blocks = (page: Page) => page.evaluate(() => (window as any).wp.data.select('core/block-editor').getBlocks().map((b: any) => ({ name: b.name, isValid: b.isValid, attributes: b.attributes })));
const content = (page: Page) => page.evaluate(() => (window as any).wp.data.select('core/editor').getEditedPostContent());

async function insertFromInserter(page: Page) {
	await page.getByRole('button', { name: /block inserter/i }).first().click();
	await page.getByRole('searchbox', { name: /search/i }).fill('Flareo');
	await page.getByRole('option', { name: 'Flareo AI chat' }).click();
	// Some editor versions keep the inserter open after a click: close it so the block's settings show.
	const close = page.getByRole('button', { name: /close (block )?inserter/i });
	if (await close.isVisible().catch(() => false)) await close.click();
}

/** The selected block's settings in the sidebar (opened if the editor starts with it closed). */
async function blockSettings(page: Page) {
	const toggle = page.getByRole('button', { name: 'Settings', exact: true }).first();
	if ((await toggle.getAttribute('aria-pressed').catch(() => null)) === 'false') await toggle.click();
	await page.getByRole('tab', { name: 'Block' }).click().catch(() => {});
}

async function saveAndReload(page: Page) {
	await page.getByRole('button', { name: 'Save draft' }).click();
	await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible({ timeout: 20_000 });
	await page.reload();
	await page.waitForFunction(() => (window as any).wp?.data?.select('core/block-editor')?.getBlocks()?.length > 0, null, { timeout: 60_000 });
}

// No REST or AI call of the plugin from the editor, and no console errors from the block.
let pluginCalls: string[] = [];
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
	pluginCalls = [];
	errors = [];
	page.on('request', (r) => r.url().includes('p21-flareo') && !r.url().includes('/build/block/') && pluginCalls.push(r.url()));
	page.on('console', (m) => m.type() === 'error' && /flareo|block/i.test(m.text()) && errors.push(m.text()));
});
test.afterEach(() => {
	expect(pluginCalls, 'the editor calls no plugin route').toEqual([]);
	expect(errors, 'no console errors from the block').toEqual([]);
});

test('inserter → inline preview at the default height; settings switch to full screen and back', async ({ page }) => {
	await newPost(page);
	await insertFromInserter(page);
	const block = canvas(page).locator('.wp-block-p21-flareo-chat');
	await expect(block).toBeVisible();
	await expect(block.locator('.p21-flareo-chat-preview__composer')).toHaveText('Ask a question…');
	await expect(block.locator('.p21-flareo-chat-preview__note')).toHaveText('Preview. The chat box appears here on the page.');
	expect(Math.round((await block.locator('.p21-flareo-chat-preview__frame').boundingBox())!.height)).toBe(600);

	// The block's settings in the sidebar.
	await blockSettings(page);
	const display = page.getByRole('radiogroup', { name: 'Display' });
	await expect(display.getByRole('radio', { name: 'In the page' })).toBeChecked();
	const height = page.getByRole('spinbutton', { name: 'Height (px)' });
	await height.fill('480');
	await height.press('Tab');
	await expect.poll(async () => (await blocks(page))[0].attributes.height).toBe(480);
	expect(Math.round((await block.locator('.p21-flareo-chat-preview__frame').boundingBox())!.height)).toBe(480);

	// Out of range is clamped to 320–1200, like the server and the widget.
	await height.fill('5000');
	await height.press('Tab');
	await expect.poll(async () => (await blocks(page))[0].attributes.height).toBe(1200);

	await display.getByRole('radio', { name: 'Full screen' }).check();
	await expect.poll(async () => (await blocks(page))[0].attributes.mode).toBe('fullscreen');
	await expect(page.getByRole('spinbutton', { name: 'Height (px)' })).toHaveCount(0); // height is for inline only
	await expect(block.locator('.p21-flareo-chat-preview__note')).toHaveText('Preview. On the page, the chat fills the whole screen.');
	await expect(page.getByText('One chat box per page: the floating chat button is hidden on pages with this block.')).toBeVisible();
});

test('one chat per page: once the block is in, the inserter offers it no more', async ({ page }) => {
	await newPost(page);
	await insertFromInserter(page);
	await expect(canvas(page).locator('.wp-block-p21-flareo-chat')).toBeVisible();
	await page.getByRole('button', { name: /block inserter/i }).first().click();
	await page.getByRole('searchbox', { name: /search/i }).fill('Flareo');
	// Older editors list it disabled; newer ones leave it out of the results. Either way it can't be added again.
	await expect(page.getByRole('listbox').or(page.getByText(/No results found/i)).first()).toBeVisible();
	await expect
		.poll(async () => {
			const opt = page.getByRole('option', { name: 'Flareo AI chat' });
			return (await opt.count()) === 0 ? 'absent' : await opt.first().getAttribute('aria-disabled');
		}, { timeout: 15_000 })
		.toMatch(/^(absent|true)$/);
	await expect(canvas(page).locator('.wp-block-p21-flareo-chat')).toHaveCount(1);
});

for (const c of [
	{ label: 'defaults', attrs: {}, saved: `<!-- wp:${NAME} /-->` },
	{ label: 'inline 480 px, wide', attrs: { height: 480, align: 'wide' }, saved: `<!-- wp:${NAME} {"height":480,"align":"wide"} /-->` },
	{ label: 'full screen, full width', attrs: { mode: 'fullscreen', align: 'full' }, saved: `<!-- wp:${NAME} {"mode":"fullscreen","align":"full"} /-->` },
]) {
	test(`saves as a dynamic block and is valid after a reload: ${c.label}`, async ({ page }) => {
		await newPost(page);
		await page.evaluate(
			([n, a]) => {
				const wp = (window as any).wp;
				wp.data.dispatch('core/block-editor').insertBlocks(wp.blocks.createBlock(n, a));
			},
			[NAME, c.attrs] as const,
		);
		expect(await content(page)).toBe(c.saved);
		await saveAndReload(page);
		const [b] = await blocks(page);
		expect(b.name).toBe(NAME);
		expect(b.isValid).toBe(true);
		expect(b.attributes).toMatchObject({ mode: 'inline', height: 600, ...c.attrs });
		expect(await content(page)).toBe(c.saved);
		await expect(canvas(page).locator('.wp-block-p21-flareo-chat .p21-flareo-chat-preview__frame')).toBeVisible();
		// No "This block contains unexpected or invalid content" and no "Your site doesn't include support…".
		await expect(canvas(page).getByText(/unexpected or invalid content|doesn.t include support/i)).toHaveCount(0);
	});
}

test('markup written by hand (the shortcode way, or an old save) with extra attributes still parses valid', async ({ page }) => {
	await newPost(page);
	await page.evaluate((n) => {
		const wp = (window as any).wp;
		wp.data.dispatch('core/block-editor').resetBlocks(wp.blocks.parse(`<!-- wp:${n} {"mode":"fullscreen","height":700,"className":"is-help"} /-->`));
	}, NAME);
	const [b] = await blocks(page);
	expect(b.isValid).toBe(true);
	expect(b.attributes).toMatchObject({ mode: 'fullscreen', height: 700, className: 'is-help' });
});

test('the block preview is readable at a narrow editor width', async ({ page }) => {
	await page.setViewportSize({ width: 600, height: 900 });
	await newPost(page);
	await page.evaluate((n) => {
		const wp = (window as any).wp;
		wp.data.dispatch('core/block-editor').insertBlocks(wp.blocks.createBlock(n, { height: 400 }));
	}, NAME);
	const frame = canvas(page).locator('.p21-flareo-chat-preview__frame');
	await expect(frame).toBeVisible();
	const box = (await frame.boundingBox())!;
	expect(box.width).toBeLessThanOrEqual(600);
	expect(await frame.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
