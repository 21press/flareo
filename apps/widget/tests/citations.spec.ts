// A4 in the page: [n] chips and numbered source cards (rest-v1 §1.4.1, ARCH C1). While streaming, only an n in
// `sources` is a chip; on done the message re-renders with sources ∪ cited, shows the cited cards and strips the rest.
// Knowledge-base sources (url "") are cards and chips without links. Everything is text nodes, never innerHTML.
import { expect, test, type Page } from '@playwright/test';

const launcher = (p: Page) => p.locator('flareo-chat .flareo-launcher');
const input = (p: Page) => p.locator('#flareo-q');
const answer = (p: Page) => p.locator('.flareo-log .flareo-msg--ai:not(.flareo-msg--intro)');
const sc = (name: string) => name + test.info().project.name.replace(/[^a-z]/g, '');

async function openChat(p: Page, s: string) {
	await p.goto(`/?s=${s}`);
	await launcher(p).click();
	await p.locator('.flareo-option--bot').click();
	await expect(input(p)).toBeVisible();
}
async function ask(p: Page, q: string) {
	await input(p).fill(q);
	await input(p).press('Enter');
}

/** Every text the streaming bubble showed, and the chip numbers in it at that moment (recorded in the page). */
async function recordStream(p: Page) {
	await p.evaluate(() => {
		const root = document.querySelector('flareo-chat')!.shadowRoot!;
		const seen: { text: string; chips: string[]; pending: boolean }[] = ((window as any).__stream = []);
		new MutationObserver(() => {
			const el = root.querySelector('.flareo-stream');
			if (!el) return;
			seen.push({
				text: el.querySelector('.flareo-stream__text')!.textContent || '',
				chips: [...el.querySelectorAll('.flareo-stream__text .flareo-cite')].map((c) => c.textContent || ''),
				pending: !!el.querySelector('.flareo-src--pending'),
			});
		}).observe(root, { subtree: true, childList: true, characterData: true });
	});
}

for (const via of ['stream', 'json'] as const) {
	test(`${via}: chips for cited sources, [99] stripped, cited cards in order, [n] in code untouched @mobile`, async ({ page }) => {
		await openChat(page, sc(via === 'json' ? 'nostreamcite' : 'cite'));
		if (via === 'stream') await recordStream(page);
		await ask(page, 'cite: do you ship to Canada?');
		const ai = answer(page);
		await expect(ai).toHaveCount(1, { timeout: 15000 });
		const body = ai.locator('.flareo-msg__body');
		// D5: the server's n (14, 3, 901, 27; 27 only in `cited`: whole-corpus mode) shows as 1, 2, 3, 4 by first use;
		// a repeat keeps its label (the list item's [14] is 1 again). [99] is gone with its space; [2024] stays text.
		await expect(body.locator('.flareo-cite')).toHaveText(['1', '2', '3', '4', '1']);
		await expect(body).toContainText('checkout 2.');
		await expect(body).toContainText('since [2024].');
		await expect(body.locator('li .flareo-cite')).toHaveText(['1']);
		const outsideCode = await body.evaluate((el) => {
			const c = el.cloneNode(true) as HTMLElement;
			c.querySelectorAll('code').forEach((x) => x.remove());
			return (c.textContent || '').replace('[2024]', '');
		});
		expect(outsideCode).not.toContain('[');
		expect(outsideCode).not.toMatch(/99|14|901|27/);
		// A chip is a link to its page with a name that says which source it is.
		const chip = body.locator('.flareo-cite').first();
		await expect(chip).toHaveAttribute('href', 'https://acme.example/help/shipping/');
		await expect(chip).toHaveAccessibleName('Source 1: Shipping to Canada');
		// Code is never touched.
		await expect(body.locator('code')).toHaveText('items[14]');
		await expect(body.locator('code .flareo-cite')).toHaveCount(0);
		// Cards: the cited ones (not the found-but-unused "Packaging"), numbered, with title and short address.
		// The card numbers match the chips (D5), in label order.
		const cards = ai.locator('.flareo-src');
		await expect(cards).toHaveCount(4);
		await expect(cards.locator('.flareo-src__n')).toHaveText(['1', '2', '3', '4']);
		await expect(cards.locator('.flareo-src__t')).toHaveText(['Shipping to Canada', 'Duties and taxes for international orders', 'Gift wrapping', 'Returns and refunds']);
		await expect(cards.nth(3).locator('.flareo-src__u')).toHaveText('acme.example/help/returns');
		await expect(cards.nth(3)).toHaveAttribute('href', 'https://acme.example/help/returns/');
		await expect(body.locator('.flareo-cite').nth(2)).toHaveAccessibleName('Source 3: Gift wrapping');
		await expect(ai.locator('.flareo-src--pending')).toHaveCount(0);
		await expect(ai.locator('.flareo-chip')).toHaveCount(0); // no old-style link chips next to the cards
		if (via === 'stream') {
			const seen: { text: string; chips: string[]; pending: boolean }[] = await page.evaluate(() => (window as any).__stream);
			expect(seen.length).toBeGreaterThan(3);
			// While streaming: never a half marker or a raw [n] on screen; chips only for found pages (never 27's 4);
			// the dashed "Finding more pages…" card until the end.
			for (const s of seen) {
				expect(s.text.replace('[2024]', '').replace(/`[^`]*`?/g, '')).not.toMatch(/\[\d|\[$/);
				expect(s.chips.every((c) => ['1', '2', '3'].includes(c))).toBe(true);
			}
			expect(seen.some((s) => s.chips.includes('3'))).toBe(true);
			// A chip keeps its number from the stream to the final message (same first-use order); the [14] in code
			// is never a chip, not even while streaming.
			expect(seen.filter((s) => s.chips.length).at(-1)!.chips).toEqual(['1', '2', '3', '1']);
			expect(seen.at(-1)!.text).toContain('`items[14]`');
			expect(seen.some((s) => s.pending)).toBe(true);
		}
	});
}

test('the dashed "Finding more pages…" card shows with the found pages while the answer streams @mobile', async ({ page }) => {
	await openChat(page, sc('citepending'));
	await ask(page, 'cite: do you ship to Canada?');
	const live = page.locator('.flareo-stream');
	await expect(live.locator('.flareo-src--pending')).toHaveText('Finding more pages…');
	await expect(live.locator('.flareo-src:not(.flareo-src--pending)')).toHaveCount(4);
	// Found cards are numbered like the chips: cited first by first use, then the rest (Packaging is never cited, so last).
	await expect(live.locator('.flareo-src:not(.flareo-src--pending) .flareo-src__t').last()).toHaveText('Packaging', { timeout: 15000 });
	await expect(live.locator('.flareo-src:not(.flareo-src--pending) .flareo-src__n')).toHaveText(['1', '2', '3', '4']);
	await expect(answer(page)).toHaveCount(1, { timeout: 15000 });
	await expect(page.locator('.flareo-stream')).toHaveCount(0);
});

test('knowledge-base sources (url ""): chips and cards with their own titles, no links @mobile', async ({ page }) => {
	await openChat(page, sc('kbcite'));
	await ask(page, 'kbcite: do you gift wrap?');
	const ai = answer(page);
	await expect(ai).toHaveCount(1, { timeout: 15000 });
	const chips = ai.locator('.flareo-msg__body .flareo-cite');
	await expect(chips).toHaveText(['1', '2']);
	await expect(ai.locator('.flareo-msg__body a')).toHaveCount(0);
	await expect(chips.first()).toHaveAccessibleName('Source 1: Gift wrapping');
	const cards = ai.locator('.flareo-src');
	await expect(cards.locator('.flareo-src__t')).toHaveText(['Gift wrapping', 'Studio packing notes']);
	await expect(ai.locator('a.flareo-src')).toHaveCount(0);
	await expect(ai.locator('.flareo-src__u')).toHaveCount(0);
});

test('hostile sources: titles stay text, bad URLs are not links, bad items dropped, no script runs @mobile', async ({ page }) => {
	await openChat(page, sc('citeinject'));
	await ask(page, 'citeinject please');
	const ai = answer(page);
	await expect(ai).toHaveCount(1, { timeout: 15000 });
	const cards = ai.locator('.flareo-src');
	// n "x" and the duplicate n 2 are dropped: the two found pages remain (nothing cited → the found pages).
	await expect(cards).toHaveCount(2);
	await expect(cards.nth(0).locator('.flareo-src__t')).toHaveText('<img src=x onerror="window.__pwned=1">');
	await expect(cards.nth(1).locator('.flareo-src__t')).toHaveText('Safe <b>doc</b>');
	await expect(ai.locator('a.flareo-src')).toHaveCount(1); // javascript: → a card without a link
	await expect(ai.locator('a.flareo-src')).toHaveAttribute('href', 'https://acme.example/docs/safe/');
	// The javascript: chip is a label, not a link; the fake [<b>3</b>] is literal text.
	await expect(ai.locator('.flareo-msg__body')).toContainText('[<b>3</b>]');
	expect(await ai.locator('.flareo-msg__body a[href^="javascript"], .flareo-msg__body a[href^="data"]').count()).toBe(0);
	expect(await ai.locator('img, script, b').count()).toBe(0);
	expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
});

test('an answer without sources keeps the doc-link chips (links, kept for 1.0)', async ({ page }) => {
	await openChat(page, sc('nocite'));
	await ask(page, 'how do I change the header?');
	const ai = answer(page);
	await expect(ai).toHaveCount(1, { timeout: 15000 });
	await expect(ai.locator('.flareo-chip')).toHaveCount(2);
	await expect(ai.locator('.flareo-src')).toHaveCount(0);
});

// J1 (JS audit; ARCH): every link from an answer, a source, the privacy line and the credit sends no Referer, no
// opener and no ranking credit, so the visitor's page URL never leaves the site.
test('links from answers, sources, the privacy line and the credit carry rel="noopener noreferrer nofollow" @mobile', async ({ page }) => {
	const REL = 'noopener noreferrer nofollow';
	await openChat(page, sc('powered'));
	await ask(page, 'cite: do you ship to Canada?');
	await expect(answer(page)).toHaveCount(1, { timeout: 15000 });
	await ask(page, 'sneaky links');
	await expect(answer(page)).toHaveCount(2, { timeout: 15000 });
	await ask(page, 'how do I change the header?');
	await expect(answer(page)).toHaveCount(3, { timeout: 15000 });
	await expect(answer(page).nth(2).locator('.flareo-chip')).toHaveCount(2);
	const seen: [string, string | null][] = await page.locator('flareo-chat').evaluate((host) =>
		[...host.shadowRoot!.querySelectorAll('a[href]')].map((a) => [
			a.className || (a.closest('.flareo-msg__body') ? 'answer-link' : /\/privacy-policy\/$/.test(a.getAttribute('href') || '') ? 'privacy' : a.outerHTML),
			a.getAttribute('rel'),
		]),
	);
	const has = (c: string) => seen.some(([k]) => k === c);
	expect(seen.filter(([k]) => k === 'answer-link').length).toBeGreaterThanOrEqual(3); // [header], [listed], the autolink, …
	// Citation chips, source cards, doc-link chips, links in the answer text, the privacy link and the credit.
	for (const c of ['flareo-cite', 'flareo-src', 'flareo-chip', 'answer-link', 'privacy', 'flareo-powered']) expect(has(c), c).toBe(true);
	for (const [k, rel] of seen) expect(rel, `rel on ${k}`).toBe(REL);
});

test('chips and cards: keyboard focus ring, 44 px card height, readable in Bold', async ({ page }) => {
	await openChat(page, sc('boldcite'));
	await ask(page, 'cite: do you ship to Canada?');
	const ai = answer(page);
	await expect(ai).toHaveCount(1, { timeout: 15000 });
	const card = ai.locator('a.flareo-src').first();
	expect((await card.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	// Keyboard focus, so :focus-visible applies. (WebKit on macOS skips links on Tab by default: checked elsewhere.)
	if (test.info().project.name !== 'webkit' && test.info().project.name !== 'mobile-webkit') {
		await card.focus();
		await page.keyboard.press('Shift+Tab');
		await page.keyboard.press('Tab');
		await expect(card).toBeFocused();
		expect(await card.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
	}
	const chip = ai.locator('.flareo-cite').first();
	const [fg, bg] = await chip.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
	expect(fg).not.toBe(bg);
});
