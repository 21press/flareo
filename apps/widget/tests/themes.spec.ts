// 1.0: one theme, DSGN21000x's "Soft" (design/v2/final/tokens-widget.css), in light and dark. Clean and Bold are gone;
// a stored theme value is ignored (ARCH, R3 decision 2). The contrast check measures the colours the widget really
// renders (each token resolved through a probe inside the shadow root), for every pair in design/v2/final/contrast.md,
// so a token edit that breaks AA fails here.
import { expect, test, type Page } from '@playwright/test';

const sc = (name: string) => name + test.info().project.name.replace(/[^a-z]/g, '');
const launcher = (p: Page) => p.locator('flareo-chat .flareo-launcher');
const panel = (p: Page) => p.locator('#flareo-panel');

/** Open the panel on a page whose own theme switch says light or dark (the widget follows it). */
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
			const c = getComputedStyle(probe).color; // color-mix() resolves to color(srgb r g b) with 0–1 channels
			const v = (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
			out[n] = c.startsWith('color(') ? v.map((x) => Math.round(x * 255)) : v;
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

// design/v2/final/contrast.md, "Chat box": [foreground, background, minimum]. Text 4.5:1, UI parts 3:1.
const TEXT = 4.5;
const UI = 3;
const PAIRS: [string, string, number][] = [
	...(['surface', 'surface-body', 'surface-sunken', 'surface-hover', 'chip', 'danger-bg', 'warning-bg'] as const).map((bg) => ['ink', bg, TEXT] as [string, string, number]),
	...(['surface', 'surface-body', 'surface-sunken', 'surface-hover'] as const).map((bg) => ['ink-muted', bg, TEXT] as [string, string, number]),
	...(['surface', 'surface-sunken', 'surface-body'] as const).map((bg) => ['link', bg, TEXT] as [string, string, number]),
	['on-brand', 'brand', TEXT],
	['on-brand', 'brand-hover', TEXT],
	['on-deep', 'deep', TEXT],
	['on-deep-muted', 'deep', TEXT],
	['danger', 'danger-bg', TEXT],
	['on-danger', 'danger', TEXT],
	['danger', 'surface', TEXT],
	['warning', 'warning-bg', TEXT],
	['success', 'success-bg', TEXT],
	['success', 'surface', TEXT],
	['border-control', 'surface', UI],
	['border-control', 'surface-body', UI],
	['focus', 'surface', UI],
	['dot', 'ring', UI],
	['online', 'surface-body', UI],
];
// Brand fills (send, cite, primary button, the tab): the fill or its 1.5px midnight edge must reach 3:1 (WCAG 1.4.11).
const FILLS = ['surface', 'surface-body'];

const CASES = [
	{ name: 'light', page: 'light' as const, ink: [0x14, 0x1b, 0x3c], body: [0xf4, 0xf1, 0xe8] },
	{ name: 'dark', page: 'dark' as const, ink: [0xee, 0xf0, 0xfa], body: [0x0d, 0x12, 0x30] },
];

for (const c of CASES) {
	test(`contrast: Soft ${c.name}, every pair in design/v2/final/contrast.md passes`, async ({ page }) => {
		await open(page, sc('themesoft'), c.page);
		await expect(page.locator('flareo-chat')).toHaveAttribute('data-scheme', c.name);
		const names = [...new Set(PAIRS.flatMap(([a, b]) => [a, b]).concat(['brand', 'edge']))];
		const t = await tokens(page, names);
		// The design's own colours arrive (no owner colour set).
		expect(t.ink).toEqual(c.ink);
		expect(t['surface-body']).toEqual(c.body);
		expect(t.brand).toEqual([0xff, 0xc5, 0x31]);
		const failures: string[] = [];
		for (const [fg, bg, min] of PAIRS) {
			const r = ratio(t[fg], t[bg]);
			if (r < min) failures.push(`${fg} on ${bg}: ${r.toFixed(2)} < ${min}`);
		}
		for (const bg of FILLS) {
			const r = Math.max(ratio(t.brand, t[bg]), ratio(t.edge, t[bg]));
			if (r < UI) failures.push(`brand fill on ${bg}: ${r.toFixed(2)} < ${UI}`);
		}
		expect(failures).toEqual([]);
	});
}

test('the tab: 62 × 56, flare yellow with the 1.5px midnight edge, docked with no edge on the screen side', async ({ page }) => {
	await page.goto(`/?s=${sc('tablook')}`);
	await expect(launcher(page)).toBeVisible();
	await page.mouse.move(0, 0);
	await expect(launcher(page)).toHaveCSS('width', '62px');
	await launcher(page).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished))); // the arrival slide
	const look = await launcher(page).evaluate((el) => {
		const cs = getComputedStyle(el);
		const r = el.getBoundingClientRect();
		// 1.5px: engines snap borders to device pixels (1px at DPR 1), so check it against the spec's 1.5 in CSS terms.
		const w = (v: string) => (parseFloat(v) >= 1 ? 'edge' : v);
		return { bg: cs.backgroundColor, edge: [cs.borderTopColor, w(cs.borderTopWidth), w(cs.borderLeftWidth), cs.borderRightWidth], radius: [cs.borderTopLeftRadius, cs.borderTopRightRadius], h: r.height, right: Math.round(innerWidth - r.right) };
	});
	expect(look).toEqual({ bg: 'rgb(255, 197, 49)', edge: ['rgb(20, 27, 60)', 'edge', 'edge', '0px'], radius: ['28px', '0px'], h: 56, right: 0 });
});

test('a stored theme is ignored: no data-theme, the Soft tab inline and after /config, no REST call before use', async ({ page, request }) => {
	for (const theme of ['bold', 'clean']) {
		const s = sc('stored' + theme);
		await page.goto(`/?s=${s}&theme=${theme}`);
		await expect(launcher(page)).toBeVisible();
		await expect(page.locator('flareo-chat')).not.toHaveAttribute('data-theme', /.*/);
		expect(await launcher(page).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 197, 49)');
		expect((await (await request.get('/__log')).json()).filter((r: { scenario: string }) => r.scenario === s)).toHaveLength(0);
		await launcher(page).click();
		await expect(page.locator('.flareo-header__status')).toBeVisible();
		await expect(page.locator('flareo-chat')).not.toHaveAttribute('data-theme', /.*/);
		await page.evaluate(() => sessionStorage.clear());
	}
});

test('an owner brand colour still applies, with a readable label and hover', async ({ page }) => {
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
