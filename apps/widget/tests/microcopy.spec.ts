// A3: SMM21000x's microcopy (marketing/04-banner-and-microcopy.md) and DSGN21000x's "Exact copy" (design/README.md).
// The strings go through t() → includes/class-widget-strings.php (npm run i18n:check).
import { expect, test, type Page } from '@playwright/test';

const sc = (name: string) => name + test.info().project.name.replace(/[^a-z]/g, '');
const launcher = (p: Page) => p.locator('flareo-chat .flareo-launcher');

async function open(p: Page, s: string) {
	await p.goto(`/?s=${s}`);
	await launcher(p).click();
	await expect(p.locator('.flareo-header__status')).toBeVisible();
}

test('greeting fallback names the site without promising "anything"; header says where answers come from', async ({ page }) => {
	await open(page, sc('nogreet'));
	await expect(page.locator('.flareo-greeting__title')).toHaveText('Hi! Ask me about Acme help.');
	await expect(page.locator('.flareo-header__status')).toHaveText('Answers from this site');
	await expect(page.locator('#flareo-panel')).not.toContainText('anything');
	await expect(launcher(page)).toHaveAttribute('aria-label', 'Close chat');
});

test('chat: placeholders with an ellipsis, "Writing…" while the answer streams, "Sources" over the cards @mobile', async ({ page }) => {
	await open(page, sc('copychat'));
	await page.locator('.flareo-option--bot').click();
	await expect(page.locator('#flareo-q')).toHaveAttribute('placeholder', 'Ask a question…');
	await page.locator('#flareo-q').fill('progressive: how do I change the header');
	await page.locator('#flareo-q').press('Enter');
	// 1.0: "Writing…" sits in the answer card's label while it streams; the header keeps where answers come from.
	await expect(page.locator('.flareo-stream .flareo-msg__status')).toHaveText('Writing…');
	await expect(page.locator('.flareo-header__status')).toHaveText('Answers from this site');
	await expect(page.locator('.flareo-log .flareo-msg--ai:not(.flareo-msg--intro)')).toBeVisible({ timeout: 20000 });
	await expect(page.locator('#flareo-panel .flareo-msg__status')).toHaveCount(0);
	await expect(page.locator('.flareo-sources .flareo-msg__label')).toHaveText('Sources');
	await expect(page.locator('#flareo-q')).toHaveAttribute('placeholder', 'Ask a follow-up…');
});

test('no answer on the site: "I couldn\'t find that on this site. Want to ask the team?" + Email the team', async ({ page }) => {
	await open(page, sc('copynoans'));
	await page.locator('.flareo-option--bot').click();
	await page.locator('#flareo-q').fill('do you ship to peru');
	await page.locator('#flareo-q').press('Enter');
	const n = page.locator('.flareo-log .flareo-notice');
	await expect(n.locator('.flareo-notice__title')).toHaveText("I couldn't find that on this site.");
	await expect(n.locator('.flareo-notice__text')).toHaveText('Want to ask the team?');
	await n.getByRole('button', { name: 'Email the team' }).click();
	// Hand-off form labels, note and button.
	await expect(page.locator('label[for="flareo-email"]')).toHaveText('Your email');
	await expect(page.locator('label[for="flareo-text"]')).toHaveText('Your question');
	await expect(page.locator('.flareo-hint')).toHaveText('The team will see this conversation.');
	await expect(page.getByRole('button', { name: 'Send to the team' })).toBeVisible();
});

async function handoff(p: Page, s: string, name: string) {
	await open(p, s);
	await p.locator('.flareo-option--human').click();
	await p.locator('#flareo-name').fill(name);
	await p.locator('#flareo-email').fill('sam@example.com');
	await p.locator('#flareo-text').fill('Do you ship to Canada?');
	await p.getByRole('button', { name: 'Send to the team' }).click();
}

test('hand-off sent: "Sent." only when the server says the email went out', async ({ page }) => {
	await handoff(page, sc('copysent'), 'Sam');
	await expect(page.locator('.flareo-end__title')).toHaveText('Sent.');
	await expect(page.locator('.flareo-end__text')).toHaveText('Replies will go to sam@example.com.');
});

test('hand-off stored but the email failed: says it is saved, not sent', async ({ page }) => {
	await handoff(page, sc('copysaved'), 'mailfail');
	await expect(page.locator('.flareo-end__title')).toHaveText('Saved.');
	await expect(page.locator('.flareo-end__text')).toHaveText('The team will see your message and reply to sam@example.com.');
	await expect(page.locator('#flareo-panel')).not.toContainText('Sent.');
});

test('hand-off failed: "Couldn\'t send this. Try again in a moment."', async ({ page }) => {
	await handoff(page, sc('copyfail'), 'crash');
	await expect(page.locator('.flareo-notice--danger')).toHaveText("Couldn't send this. Try again in a moment.");
});

test('daily limit: title, body without "we\'ll reply", "Email the team", placeholder', async ({ page }) => {
	await open(page, sc('copylimit'));
	await page.locator('.flareo-option--bot').click();
	await page.locator('#flareo-q').fill('daily cap');
	await page.locator('#flareo-q').press('Enter');
	const card = page.locator('.flareo-notice--warning');
	await expect(card.locator('.flareo-notice__title')).toHaveText("You've reached today's question limit.");
	await expect(card.locator('.flareo-notice__text')).toHaveText('You can ask again after midnight (site time), or email the team.');
	await expect(card).not.toContainText("we'll reply");
	await expect(card.getByRole('button', { name: 'Email the team' })).toBeVisible();
	await expect(page.locator('#flareo-q')).toHaveAttribute('placeholder', 'Question limit reached');
});
