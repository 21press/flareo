// A5: the ask client against a buffering host, plus request_id, the busy retry and the gate codes (rest-v1 §1.4–1.5,
// ARCH review C5 and Q1/Q2). The mock is idempotent on request_id like the plugin.
import { expect, test, type Page } from '@playwright/test';

const launcher = (p: Page) => p.locator('flareo-chat .flareo-launcher');
const input = (p: Page) => p.locator('#flareo-q');
const answer = (p: Page) => p.locator('.flareo-log .flareo-msg--ai:not(.flareo-msg--intro)');
const visitorMeta = (p: Page) => p.locator('.flareo-msg--visitor .flareo-msg__meta--error');
const sc = (name: string) => name + test.info().project.name.replace(/[^a-z]/g, '');
const debug = async (request: any, scenario: string) => (await (await request.get('/__debug')).json()).filter((r: any) => r.scenario === scenario);
const asks = async (request: any, scenario: string) => (await debug(request, scenario)).filter((r: any) => r.route === 'ask-body');
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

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

test('buffering host: no stream event in 4 s → one JSON retry with the same request_id, "Thinking…", then the answer @mobile', async ({ page, request }) => {
	test.setTimeout(30_000);
	await openChat(page, sc('stall'));
	const t0 = Date.now();
	await ask(page, 'stallproxy: do you ship to Canada? cite');
	// Before 4 s: the plain typing dots. Then "Thinking…" while the JSON retry runs.
	await expect(page.locator('.flareo-typing')).toBeVisible();
	await expect(page.locator('.flareo-typing__slow')).toHaveCount(0);
	await expect(page.locator('.flareo-typing__slow')).toHaveText('Thinking…', { timeout: 6000 });
	expect(Date.now() - t0).toBeGreaterThanOrEqual(3500);
	await expect(answer(page)).toHaveCount(1, { timeout: 8000 });
	expect(Date.now() - t0).toBeLessThan(8000); // well before the buffered stream would have arrived
	// The JSON answer renders like a streamed one: chips and cited cards.
	await expect(answer(page).locator('.flareo-msg__body .flareo-cite')).toHaveText(['1', '2', '3', '4', '1']);
	await expect(answer(page).locator('.flareo-src')).toHaveCount(4);
	await expect(page.locator('.flareo-typing')).toHaveCount(0);
	const tries = await asks(request, sc('stall'));
	expect(tries).toHaveLength(2);
	expect(tries[0].accept).toContain('text/event-stream');
	expect(tries[1].accept).toBe('application/json');
	expect(tries[0].rid).toMatch(UUID4);
	expect(tries[1].rid).toBe(tries[0].rid);
	await expect(page.locator('.flareo-msg--visitor')).toHaveCount(1);
});

test('a stream that starts within 4 s is not cut off, however long the answer takes @mobile', async ({ page, request }) => {
	test.setTimeout(30_000);
	await openChat(page, sc('progressive'));
	await ask(page, 'progressive: how do I change the header?');
	await expect(answer(page)).toHaveCount(1, { timeout: 20000 });
	const tries = await asks(request, sc('progressive'));
	expect(tries).toHaveLength(1);
	expect(tries[0].accept).toContain('text/event-stream');
});

test('/config streaming "buffered": asks with JSON straight away, no stream try', async ({ page, request }) => {
	await openChat(page, sc('bufferedcfg'));
	await ask(page, 'cite: how do I change the header?');
	await expect(answer(page)).toHaveCount(1, { timeout: 8000 });
	await expect(answer(page).locator('.flareo-msg__body .flareo-cite')).toHaveText(['1', '2', '3', '4', '1']);
	const tries = await asks(request, sc('bufferedcfg'));
	expect(tries).toHaveLength(1);
	expect(tries[0].accept).toBe('application/json');
	expect(tries[0].rid).toMatch(UUID4);
});

test('one request_id per question: each new question gets a new one @mobile', async ({ page, request }) => {
	await openChat(page, sc('rids'));
	await ask(page, 'how do I change the header?');
	await expect(answer(page)).toHaveCount(1, { timeout: 8000 });
	await ask(page, 'and the footer?');
	await expect(answer(page)).toHaveCount(2, { timeout: 8000 });
	const tries = await asks(request, sc('rids'));
	expect(tries).toHaveLength(2);
	expect(tries[0].rid).toMatch(UUID4);
	expect(tries[1].rid).toMatch(UUID4);
	expect(tries[1].rid).not.toBe(tries[0].rid);
});

test('busy (rate_limited, scope busy): one automatic retry after retry_after with the same request_id, "Thinking…" @mobile', async ({ page, request }) => {
	await openChat(page, sc('busynew'));
	await ask(page, 'busyonce: how do I change the header?');
	await expect(page.locator('.flareo-typing__slow')).toHaveText('Thinking…');
	await expect(answer(page)).toHaveCount(1, { timeout: 8000 });
	await expect(visitorMeta(page)).toHaveCount(0);
	const tries = await asks(request, sc('busynew'));
	expect(tries).toHaveLength(2);
	expect(tries[1].rid).toBe(tries[0].rid);
});

test('the visitor\'s own Try again resends the same request_id (no second message on the server)', async ({ page, request }) => {
	await openChat(page, sc('retryrid'));
	await ask(page, 'overload: how do I change the header?');
	await expect(visitorMeta(page)).toContainText('Not sent.');
	await visitorMeta(page).getByRole('button', { name: 'Try again' }).click();
	await expect(visitorMeta(page)).toContainText('Not sent.'); // the trigger word fails again
	const tries = await asks(request, sc('retryrid'));
	expect(tries).toHaveLength(2);
	expect(tries[1].rid).toBe(tries[0].rid);
});

test('closed (409): a "This chat has ended" card with New chat, which starts a new conversation @mobile', async ({ page, request }) => {
	await openChat(page, sc('closedconv'));
	await ask(page, 'closedconv please');
	const card = page.locator('.flareo-notice', { hasText: 'This chat has ended.' });
	await expect(card).toBeVisible();
	await expect(card).toContainText('Start a new chat to keep asking.');
	// Not renewed silently: one ask only.
	expect(await asks(request, sc('closedconv'))).toHaveLength(1);
	await card.getByRole('button', { name: 'New chat' }).click();
	await expect(page.locator('.flareo-msg--intro')).toBeVisible();
	await expect(page.locator('.flareo-msg--visitor')).toHaveCount(0);
	await ask(page, 'how do I change the header?');
	await expect(answer(page)).toHaveCount(1, { timeout: 8000 });
});

test('disabled (503 gate code): the off view now, and no launcher on the next page of this session @mobile', async ({ page }) => {
	await openChat(page, sc('switchoff'));
	await ask(page, 'switchoff now');
	await expect(page.locator('#flareo-panel')).toContainText('Help isn\'t available right now. Please try again later.');
	await page.goto(`/?s=${sc('switchoff')}`);
	await page.waitForTimeout(400);
	await expect(page.locator('flareo-chat')).toHaveCount(0);
});

test('a popup whose chat was switched off removes its launcher when the panel closes', async ({ page }) => {
	test.skip(test.info().project.name.startsWith('mobile'));
	await openChat(page, sc('switchclose'));
	await ask(page, 'switchoff now');
	await expect(page.locator('#flareo-panel')).toContainText('Help isn\'t available right now.');
	await page.locator('#flareo-panel').getByRole('button', { name: 'Close chat' }).click();
	await expect(page.locator('flareo-chat')).toHaveCount(0);
});

test('blocked: "This question can\'t be answered here." without Try again @mobile', async ({ page }) => {
	await openChat(page, sc('refuse'));
	await ask(page, 'refuseme: something not allowed');
	await expect(visitorMeta(page)).toHaveText('This question can\'t be answered here.');
	await expect(page.locator('.flareo-msg--visitor').getByRole('button', { name: 'Try again' })).toHaveCount(0);
	await expect(input(page)).toBeEnabled();
});

test('budget_reached: the assistant-unavailable card with Email the team; no lock until next month @mobile', async ({ page }) => {
	await openChat(page, sc('budget'));
	await ask(page, 'budgetout question');
	const card = page.locator('.flareo-notice--danger');
	await expect(card).toContainText('The assistant is unavailable right now');
	await expect(card.getByRole('button', { name: 'Email the team' })).toBeVisible();
	await expect(page.locator('.flareo-notice--warning')).toHaveCount(0);
});

test('no_provider corpus_building: Try again (the AI stays on); no_provider no_key: unavailable card', async ({ page }) => {
	await openChat(page, sc('noprov'));
	await ask(page, 'warming up?');
	await expect(visitorMeta(page)).toContainText('Not sent.');
	await expect(input(page)).toBeVisible();
	await ask(page, 'down again?');
	await expect(page.locator('.flareo-notice--danger')).toContainText('The assistant is unavailable right now');
});
