// The default bot name is "Assistant", a neutral name. With no name and no texts from the site (?s=nobot), the widget's own
// fallbacks say Assistant: the teaser, the home card, the chat header and the intro.
import { expect, test } from '@playwright/test';

test('with no name set, the teaser, home card, chat header and intro say Assistant @mobile', async ({ page }) => {
	await page.goto('/?s=nobot&teaser=1');
	await expect(page.locator('flareo-chat .flareo-teaser')).toBeVisible({ timeout: 6000 });
	await expect(page.locator('flareo-chat .flareo-teaser')).toContainText('👋 Hi, this is Assistant. How can I help you?');
	await page.locator('flareo-chat .flareo-launcher').click();
	await expect(page.locator('.flareo-option--bot')).toContainText('Talk to Assistant');
	await page.locator('.flareo-option--bot').click();
	await expect(page.locator('#flareo-panel')).toContainText('Assistant');
	await expect(page.locator('.flareo-msg--intro')).toContainText("Hi, I'm Assistant. Ask me anything and I'll answer from our docs.");
	await expect(page.locator('#flareo-panel')).not.toContainText('Rio');
});
