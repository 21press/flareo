// A1 themes: DSGN21000x's Clean (light/dark) and Bold token sets, renamed --fl-* → --flareo-*.
// The contrast check measures the colours the widget really renders (each token resolved through a probe inside
// the shadow root), for every pair in design/widget/contrast.md, so a token edit that breaks AA fails here.
import { expect, test, type Page } from '@playwright/test';

const sc = (name: string) => name + test.info().project.name.replace(/[^a-z]/g, '');
const launcher = (p: Page) => p.locator('flareo-chat .flareo-launcher');
const panel = (p: Page) => p.locator('#flareo-panel');

/** Open the panel on a page whose own theme switch says light or dark (Clean follows it; Bold ignores it). */
async function open(p: Page, scenario: string, pageScheme: 'light' | 'dark', theme = '') {
	await p.goto(`/?s=${scenario}${theme ? '&theme=' + theme : ''}`);
	await p.evaluate((s) => document.documentElement.setAttribute('data-theme', s), pageScheme); // the widget follows it live
	await launcher(p).click();
	await expect(p.locator('.flareo-header__status')).toBeVisible();
}

/** Every token as the browser resolves it (rgb), read inside the open panel. */
async function tokens(p: Page, names: string[]): Promise<Record<string, number[]>> {
	return p.evaluate((list) => {
		const root = document.querySelector('flareo-chat')!.shadowRoot!;
		const probe = document.createElement('i');
		root.querySelector('.flareo-panel')!.appendChild(probe);
		const out: Record<string, number[]> = {};
		for (const n of list) {
			probe.style.color = `var(--flareo-${n})`;
			out[n] = (getComputedStyle(probe).color.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
		}
		probe.remove();
		return out;
	}, names);
}

const lum = ([r, g, b]: number[]) => {
	const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
	return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: number[], b: number[]) => {
	const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
	return (x + 0.05) / (y + 0.05);
};

// design/widget/contrast.md: [foreground, background, minimum]. Text 4.5:1, UI parts 3:1.
const TEXT = 4.5;
const UI = 3;
const PAIRS: [string, string, number][] = [
	...(['surface', 'surface-body', 'surface-hover', 'surface-sunken'] as const).flatMap((bg) => [
		['ink', bg, TEXT] as [string, string, number],
		['ink-muted', bg, TEXT] as [string, string, number],
	]),
	['on-brand', 'brand', TEXT],
	['on-brand', 'brand-hover', TEXT],
	['link', 'surface', TEXT],
	['link', 'surface-body', TEXT],
	['danger', 'danger-bg', TEXT],
	['ink', 'danger-bg', TEXT],
	['warning', 'warning-bg', TEXT],
	['ink', 'warning-bg', TEXT],
	['success', 'surface', TEXT],
	['danger', 'surface', TEXT],
	['border-control', 'surface', UI],
	['border-control', 'surface-sunken', UI],
	['border-control', 'surface-body', UI],
	['focus', 'surface', UI],
	['focus', 'surface-body', UI],
	['brand', 'surface', UI],
];

const CASES = [
	{ name: 'Clean light', scenario: 'themeclean', page: 'light' as const, theme: '', expect: { scheme: 'light', ink: [0x1a, 0x17, 0x14], brand: [0xb8, 0x36, 0x0a] } },
	{ name: 'Clean dark', scenario: 'themeclean', page: 'dark' as const, theme: '', expect: { scheme: 'dark', ink: [0xf5, 0xf2, 0xee], brand: [0xff, 0x7a, 0x45] } },
	{ name: 'Bold on a light site', scenario: 'boldtheme', page: 'light' as const, theme: 'bold', expect: { scheme: 'light', ink: [0x1a, 0x12, 0x0d], brand: [0xff, 0x5a, 0x1f] } },
	{ name: 'Bold on a dark site', scenario: 'boldtheme', page: 'dark' as const, theme: 'bold', expect: { scheme: 'light', ink: [0x1a, 0x12, 0x0d], brand: [0xff, 0x5a, 0x1f] } },
];

for (const c of CASES) {
	test(`contrast: ${c.name}, every pair in design/widget/contrast.md passes`, async ({ page }) => {
		await open(page, sc(c.scenario), c.page, c.theme);
		const host = page.locator('flareo-chat');
		await expect(host).toHaveAttribute('data-scheme', c.expect.scheme);
		const names = [...new Set(PAIRS.flatMap(([a, b]) => [a, b]).concat(['fill-border', 'header-bg']))];
		const t = await tokens(page, names);
		// The design's own colours arrive (no owner colour set).
		expect(t.ink).toEqual(c.expect.ink);
		expect(t.brand).toEqual(c.expect.brand);
		const failures: string[] = [];
		for (const [fg, bg, min] of PAIRS) {
			let r = ratio(t[fg], t[bg]);
			// Bold: ember on paper is 2.86:1; every Bold brand fill carries a 2px ink outline, which is the 3:1 edge.
			if (fg === 'brand' && c.theme === 'bold' && r < min) r = ratio(t['fill-border'], t[bg]);
			if (r < min) failures.push(`${fg} on ${bg}: ${r.toFixed(2)} < ${min}`);
		}
		if (c.theme === 'bold') {
			expect(ratio(t['fill-border'], t['surface-body'])).toBeGreaterThanOrEqual(UI);
			if (ratio(t['on-brand'], t['header-bg']) < TEXT) failures.push('on-brand on header-bg');
		}
		expect(failures).toEqual([]);
	});
}

test('Bold: brand fills carry the ink outline, the header is ember, the launcher is 60px', async ({ page }) => {
	await open(page, sc('boldlook'), 'light', 'bold');
	const box = await launcher(page).boundingBox();
	// The launcher shows the panel's chevron while open; its size is still the theme's.
	expect(Math.round(box!.width)).toBe(60);
	const look = await page.evaluate(() => {
		const root = document.querySelector('flareo-chat')!.shadowRoot!;
		const cs = (sel: string) => getComputedStyle(root.querySelector(sel)!);
		return { header: cs('.flareo-header').backgroundColor, launcherBorder: cs('.flareo-launcher').borderTopColor, shadow: cs('.flareo-panel').boxShadow };
	});
	expect(look.header).toBe('rgb(255, 90, 31)');
	expect(look.launcherBorder).toBe('rgb(26, 18, 13)');
	expect(look.shadow).toContain('4px 4px 0px');
});

// DSGN screenshot review fix 14: Bold's 3px ember underline runs unbroken under descenders; Clean keeps the default.
for (const [theme, scenario, skip] of [['bold', 'boldlook', 'none'], ['', 'themeclean', 'auto']] as const) {
	test(`link underline skip-ink: ${theme || 'clean'} → ${skip}`, async ({ page }) => {
		await open(page, sc(scenario), 'light', theme);
		const got = await page.evaluate(() => {
			const root = document.querySelector('flareo-chat')!.shadowRoot!;
			const md = document.createElement('div');
			md.className = 'md';
			md.innerHTML = '<a href="#x">Tracking your order</a>';
			root.querySelector('.flareo-panel')!.appendChild(md);
			const v = getComputedStyle(md.querySelector('a')!).textDecorationSkipInk;
			md.remove();
			return v;
		});
		expect(got).toBe(skip);
	});
}

test('theme comes inline before /config: no REST call, launcher already Bold', async ({ page, request }) => {
	const s = sc('boldinline');
	await page.goto(`/?s=${s}&theme=bold`);
	await expect(launcher(page)).toBeVisible();
	await expect(page.locator('flareo-chat')).toHaveAttribute('data-theme', 'bold');
	await expect(page.locator('flareo-chat')).toHaveAttribute('data-scheme', 'light');
	const bg = await launcher(page).evaluate((el) => getComputedStyle(el).backgroundColor);
	expect(bg).toBe('rgb(255, 90, 31)');
	expect((await (await request.get('/__log')).json()).filter((r: { scenario: string }) => r.scenario === s)).toHaveLength(0);
});

test('/config theme wins over the inline one (settings changed after the page was cached)', async ({ page }) => {
	await page.goto(`/?s=${sc('boldlate')}&theme=clean`);
	await expect(page.locator('flareo-chat')).toHaveAttribute('data-theme', 'clean');
	await launcher(page).click();
	await expect(page.locator('.flareo-header__status')).toBeVisible();
	await expect(page.locator('flareo-chat')).toHaveAttribute('data-theme', 'bold');
});

test('an owner brand colour still applies in Clean, with a readable label and hover', async ({ page }) => {
	await open(page, 'brand', 'light');
	const t = await tokens(page, ['brand', 'on-brand', 'brand-hover']);
	expect(t.brand).toEqual([0xb4, 0x48, 0x2a]);
	expect(ratio(t['on-brand'], t.brand)).toBeGreaterThanOrEqual(TEXT);
	expect(ratio(t['on-brand'], t['brand-hover'])).toBeGreaterThanOrEqual(ratio(t['on-brand'], t.brand));
});

// J2 (JS audit): only #rrggbb is a brand colour, as the server stores; var(), currentColor, color-mix(), rgb() and
// short hex are ignored, so the defaults stay.
test('brand colours other than #rrggbb are ignored: no brand or palette property is set', async ({ page }) => {
	await open(page, 'brandsyntax', 'light');
	const set = await page.locator('flareo-chat').evaluate((host) =>
		[...(host as HTMLElement).style].filter((k) => /^--flareo-(brand|on-brand|brand-hover|surface|ink)/.test(k)),
	);
	expect(set).toEqual([]);
});

test('no web fonts: the system stack only', async ({ page }) => {
	const fonts: string[] = [];
	page.on('request', (r) => r.resourceType() === 'font' && fonts.push(r.url()));
	await page.goto(`/?s=${sc('sysfont')}`);
	await launcher(page).click();
	await expect(panel(page)).toBeVisible();
	const family = await page.evaluate(() => getComputedStyle(document.querySelector('flareo-chat')!.shadowRoot!.querySelector('.flareo-panel')!).getPropertyValue('--flareo-font'));
	expect(family).not.toMatch(/Funnel|Space Mono/);
	expect(fonts).toEqual([]);
});
