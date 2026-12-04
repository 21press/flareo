// The bubble: the only script on every page. Deferred, no REST call, no layout shift.
// It draws a fixed launcher inside a shadow root and loads the panel chunk on first use, or right away
// when the panel was open on the previous page of this tab (PLAN §8.1, transcript between pages).
import { applyBrand, themeOf } from './color';
import { launcherCss } from './bubble-css';
import { OFF_KEY, OPEN_KEY } from './keys';
import { consentGuard, keepOnTop } from './stacking';
import { teaserAndPulse } from './teaser';
import { paintBotIcon } from './bot-icon';
import type { Brand, BootData, MountContext, PanelApi } from './types';
import { t } from './i18n';

declare const __PANEL_FILE__: string;

type PanelGlobal = { mount(ctx: MountContext): PanelApi };
type Win = Window & { FlareoWidget?: BootData; FlareoPanel?: PanelGlobal; __daBooted?: 1 };

const SVG = (cls: string, d: string, w = '1.5') =>
	`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/** The launcher shows the bot's icon (plan §8.8): one span.i-chat painted by bot-icon.ts, like every other place. */
const launcherIcon = (boot: BootData, name?: string | null, url?: string | null) => {
	const el = document.createElement('span');
	el.className = 'i-chat';
	paintBotIcon(el, name ?? boot.brand?.launcher_icon, url ?? boot.bot_avatar_url);
	return el;
};
const ICONS_REST = SVG('i-open', 'M6 9.5l6 6 6-6', '1.75') + '<span class="flareo-spin" aria-hidden="true"></span>';

(() => {
	const w = window as Win;
	if (w.__daBooted) return;
	const boot = w.FlareoWidget;
	if (!boot || typeof boot.root !== 'string' || !boot.root) return;
	w.__daBooted = 1;
	// Admin live preview (BootData.preview): never set on the site, see types.ts.
	const preview = boot.preview && typeof boot.preview === 'object' ? boot.preview : null;

	const self = document.currentScript as HTMLScriptElement | null;
	const scriptUrl = (self && self.src) || '';

	const start = () => {
		// A2 modes: an embed from the shortcode or block (`[data-flareo-chat]`, data-mode inline|fullscreen) puts the chat in
		// the page and replaces the popup there (one chat per page: they would share one conversation). Without one, the
		// popup, unless placement rules hid it on this page (boot.popup false).
		const embed = preview ? null : document.querySelector<HTMLElement>('[data-flareo-chat]');
		if (!embed && boot.popup === false) return;
		try {
			if (!preview && sessionStorage.getItem(OFF_KEY)) return; // the server said chat is off here (rest-v1 §1.5)
		} catch {
			/* storage off */
		}
		const mode = embed ? (embed.getAttribute('data-mode') === 'fullscreen' ? 'fullscreen' : 'inline') : 'popup';
		const host = document.createElement('flareo-chat');
		// Hard reset against theme rules that target any element (* {…}, body > * {…}).
		// Popup: fixed, max z-index, last child of <body> (PLAN v1.6 §8.1): above everything, ties won by DOM order.
		// Embed: a block in the page's flow; fullscreen draws its panel fixed over the viewport from inside it.
		host.setAttribute('style', embed ? 'all:initial!important;display:block!important;position:relative!important;width:100%!important' : 'all:initial!important;display:block!important;position:fixed!important;z-index:2147483647!important;top:0!important;left:0!important;width:0!important;height:0!important');
		host.setAttribute('data-mode', mode);
		const h = Math.min(1200, Math.max(320, parseInt(embed?.getAttribute('data-height') || '', 10) || 600));
		if (mode === 'inline') host.style.setProperty('--flareo-embed-h', h + 'px');
		const shadow = host.attachShadow({ mode: 'open' });

		// Light/dark (SPEC §3): brand.scheme forces it; "auto" follows <html data-theme> (a theme's own toggle), else the OS.
		let pref: Brand['scheme'] = boot.brand?.scheme;
		const mq = matchMedia('(prefers-color-scheme: light)');
		const setScheme = (p?: Brand['scheme']) => {
			if (p) pref = p;
			let s: 'light' | 'dark';
			if (pref === 'light' || pref === 'dark') s = pref;
			else {
				const root = document.documentElement;
				const t = (root.getAttribute('data-theme') || '').toLowerCase();
				s = t === 'light' || t === 'dark' ? t : root.classList.contains('dark') ? 'dark' : pageTone() || (mq.matches ? 'light' : 'dark');
			}
			// Bold has one look for light and dark sites (DSGN21000x): always the light tokens under it.
			if (host.getAttribute('data-theme') === 'bold') s = 'light';
			host.setAttribute('data-scheme', s);
		};
		host.setAttribute('data-theme', themeOf(boot.brand?.theme)); // before setScheme: Bold is always light
		setScheme();
		addEventListener('load', () => setScheme());
		new MutationObserver(() => setScheme()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
		mq.addEventListener?.('change', () => setScheme());

		const style = document.createElement('style');
		style.textContent = launcherCss;
		shadow.appendChild(style);

		// Static, trusted markup only (icons). No server data ever goes through innerHTML.
		const launcher = document.createElement('button');
		launcher.type = 'button';
		launcher.className = 'flareo-launcher';
		const label = boot.brand?.name ? /* translators: %s: the chat box's name. */ t('Open %s', boot.brand.name) : t('Open chat');
		launcher.setAttribute('aria-label', label);
		launcher.setAttribute('aria-haspopup', 'dialog');
		launcher.setAttribute('aria-expanded', 'false');
		launcher.innerHTML = ICONS_REST;
		launcher.prepend(launcherIcon(boot));
		// Embeds have no launcher: the panel stays open in the page. The button stays detached (the panel sets its state).
		if (!embed) shadow.appendChild(launcher);
		const probe = document.createElement('i');
		probe.className = 'flareo-probe';
		probe.setAttribute('aria-hidden', 'true');
		shadow.appendChild(probe);
		// Admin preview: on the page like on the site (fixed, bottom corner), or inside #flareo-preview-stage when the
		// screen provides one. On the page it keeps the site's stacking and lifts above fixed bars (the save bar).
		const stage = preview && document.getElementById('flareo-preview-stage');
		(embed || stage || document.body).appendChild(host);
		if (!stage && !embed) {
			keepOnTop(host, shadow);
			consentGuard(host, launcher, probe);
		}

		applyBrand(host, shadow, boot.brand || (boot.accent ? { color_light: boot.accent } : null));

		let panel: PanelApi | null = null;
		let loading: Promise<PanelApi> | null = null;
		const ctx: MountContext = { shadow, host, launcher, boot, paintBotIcon, setScheme };

		const load = (): Promise<PanelApi> => {
			if (loading) return loading;
			loading = new Promise<PanelApi>((resolve, reject) => {
				if (w.FlareoPanel) return resolve(w.FlareoPanel.mount(ctx));
				const s = document.createElement('script');
				s.src = new URL(__PANEL_FILE__, scriptUrl || location.href).href;
				s.async = true;
				s.onload = () => (w.FlareoPanel ? resolve(w.FlareoPanel.mount(ctx)) : reject(new Error('panel')));
				s.onerror = () => reject(new Error('panel'));
				document.head.appendChild(s);
			}).catch((e) => {
				loading = null; // allow a retry on the next click
				throw e;
			});
			return loading;
		};

		const openPanel = (quiet = false) => {
			launcher.setAttribute('aria-busy', 'true');
			return load()
				.then((p) => {
					panel = p;
					launcher.removeAttribute('aria-busy');
					launcher.removeAttribute('data-error');
					if (embed) launcher.remove();
					p.open(quiet);
				})
				.catch(() => {
					launcher.removeAttribute('aria-busy');
					launcher.setAttribute('data-error', '');
					const msg = t('Help could not load. Select to try again.');
					launcher.setAttribute('aria-label', msg);
					// An embed has no launcher to carry the error dot: show the message itself as the retry button.
					if (embed) {
						launcher.className = 'flareo-launcher flareo-retry';
						launcher.textContent = msg;
						shadow.appendChild(launcher);
					}
				});
		};

		// Warm the chunk when the pointer or keyboard reaches the launcher. Still no REST call.
		const warm = () => void load().catch(() => {});
		launcher.addEventListener('pointerenter', warm, { once: true });
		launcher.addEventListener('focus', warm, { once: true });
		launcher.addEventListener('click', () => (panel ? panel.toggle() : openPanel()));

		if (preview) {
			// Brand and scheme follow the settings screen; the panel follows the same event for the rest.
			addEventListener('flareo:preview', (e) => {
				const c = (e as CustomEvent<typeof preview>).detail;
				if (!c || typeof c !== 'object') return;
				applyBrand(host, shadow, c.brand, c.theme);
				setScheme(c.brand?.scheme || 'auto');
				// Swap the launcher icon (the bot's icon, §8.8): bundled marks, or the uploaded image by src.
				launcher.querySelector('.i-chat')?.replaceWith(launcherIcon(boot, c.brand?.launcher_icon || 'assistant', c.bot_avatar_url || ''));
			});
			// On a phone the open panel is full-screen and would cover the settings: there it opens from the launcher.
			if (!matchMedia('(max-width: 639.98px)').matches) void openPanel(true);
			return;
		}

		if (embed) {
			// Inline: load when it comes near the viewport (no panel bytes for a chat at the bottom of a long page).
			// Fullscreen: at once. Opened quietly: the page keeps its focus.
			const go = () => void openPanel(true);
			if (mode === 'fullscreen' || !('IntersectionObserver' in window)) go();
			else {
				const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && (io.disconnect(), go()), { rootMargin: '300px' });
				io.observe(host);
			}
			return;
		}

		// The visitor had the panel open on the previous page of this tab: reopen it as it was.
		let wasOpen = false;
		try {
			wasOpen = sessionStorage.getItem(OPEN_KEY) === '1';
		} catch {
			/* storage off */
		}
		teaserAndPulse(boot, host, shadow, launcher, () => (panel ? panel.open() : void openPanel()));
		if (wasOpen) void openPanel(true);
	};

	if (document.body) start();
	else document.addEventListener('DOMContentLoaded', start);
})();

/** The page's own tone from its background, for sites that are dark (or light) without a data-theme switch,
 *  such as acme.example: following only the OS would put a dark launcher on a dark page. Null if transparent. */
function pageTone(): 'light' | 'dark' | null {
	for (const el of [document.body, document.documentElement]) {
		if (!el) continue;
		const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
		if (!m) continue;
		const [r, g, b, a = 1] = m.map(Number);
		if (a < 0.5) continue;
		return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128 ? 'dark' : 'light';
	}
	return null;
}
