// §19.3: the chat box has no i18n runtime. The plugin prints the translated strings as FlareoWidget.i18n
// ({ English: translation }, only those that differ); the dev page does the same with ?lang=de.
import { expect, test, type Page } from '@playwright/test';

const launcher = (p: Page) => p.locator('flareo-chat .flareo-launcher');

test('English by default: no dictionary, the code’s own strings @mobile', async ({ page }) => {
	await page.goto('/?s=ok');
	await expect(launcher(page)).toHaveAttribute('aria-label', 'Open chat');
	await launcher(page).click();
	await page.locator('.flareo-option--bot').click();
	await expect(page.locator('#flareo-q')).toHaveAttribute('placeholder', 'Ask a question…');
});

test('with FlareoWidget.i18n, the bubble and the panel use the translations @mobile', async ({ page }) => {
	await page.goto('/?s=ok&lang=de');
	await expect(launcher(page)).toHaveAttribute('aria-label', 'Hilfe öffnen'); // widget.js (the bubble)
	await launcher(page).click();
	await expect(page.locator('#flareo-panel')).toBeVisible();
	await page.locator('.flareo-option--bot').click();
	await expect(page.locator('#flareo-q')).toHaveAttribute('placeholder', 'Stellen Sie eine Frage'); // the lazy panel
	await expect(page.getByRole('button', { name: 'Zurück' })).toBeVisible();
	// A string the dictionary doesn't have stays English.
	await expect(page.locator('#flareo-panel')).toContainText('AI');
});
