// Launcher teaser and beacon pulse (PLAN §8.5), in the bubble script: they run before the chat opens.
// - Teaser (v1.11, per visit = a tab session, sessionStorage): 3 s after the visit's first page, unless the chat was
//   opened in this visit. Once per visit; still open on navigation → it stays. Untouched for 15 s → it auto-hides.
//   Opening the chat or Escape on the focused teaser hides it for the rest of the visit. Waits while the consent
//   guard hides the launcher; never with the panel open. Text via textContent only.
// - Pulse (per page view; 1.0, R5: no repeat): the tab slides in from the screen edge as it appears (CSS), then
//   nudges sideways twice in 1.2 s, once, 1 s after the page loads. Nothing repeats on its own (WCAG 2.2.2).
//   Independent of the teaser. Opening the panel or Escape on the teaser before then cancels it for this page view.
//   A hidden tab waits and nudges once when it is shown; hover or focus on the launcher skips it; none with
//   reduced motion (here and in CSS). CSS translate only; at most one timer is pending.
import { VISIT_KEY } from './keys';
import type { BootData } from './types';
import { t } from './i18n';

type Visit = { opened?: 1; quiet?: 1; teaser?: 'open' | 'done' };
const visit = (): Visit => {
	try {
		return JSON.parse(sessionStorage.getItem(VISIT_KEY) || '{}') || {};
	} catch {
		return {};
	}
};
const save = (v: Visit) => {
	try {
		sessionStorage.setItem(VISIT_KEY, JSON.stringify({ ...visit(), ...v }));
	} catch {
		/* storage off: this page view still behaves */
	}
};

export function teaserAndPulse(boot: BootData, host: HTMLElement, shadow: ShadowRoot, launcher: HTMLElement, open: () => void): void {
	const tz = boot.teaser || {};
	const bot = (boot.bot_name || 'Assistant').trim();
	const text = (typeof tz.text === 'string' && tz.text.trim() ? tz.text : /* translators: %s: the bot's name. */ t('👋 Hi, this is %s. How can I help you?', bot)).slice(0, 120);
	const finished = () => {
		const v = visit();
		return !!(v.opened || v.quiet);
	};

	// ----- teaser -----
	let teaser: HTMLElement | null = null;
	let showing = false;
	const v0 = visit();
	let eligible = tz.enabled !== false && !v0.opened && !v0.quiet && v0.teaser !== 'done';
	// Auto-hide (v1.11.1): untouched for 15 s, the teaser fades out. That counts as shown for the visit (no
	// re-greet) but not as a dismissal. Hover or focus pauses the countdown.
	let left = 15000;
	let since = 0;
	let hideT = 0;
	let held = false;
	const countdown = (run: boolean) => {
		clearTimeout(hideT);
		if (since) left -= Date.now() - since;
		since = 0;
		if (run && showing && !held) {
			since = Date.now();
			hideT = window.setTimeout(autoHide, Math.max(0, left));
		}
	};
	const autoHide = () => {
		since = 0;
		save({ teaser: 'done' });
		eligible = false;
		setShowing(false); // v1.15: the pulse is independent of the teaser, so nothing to re-arm
	};
	const setShowing = (on: boolean) => {
		showing = on;
		if (teaser) teaser.hidden = !on;
		host.toggleAttribute('data-teaser', on);
		if (on) save({ teaser: 'open' });
		countdown(on);
	};
	if (eligible) {
		teaser = document.createElement('div');
		teaser.className = 'flareo-teaser';
		teaser.hidden = true;
		// §8.6: one message bubble beside the tab, no × (1.0, W2: no avatar). One button, "Open chat: {text}".
		const go = document.createElement('button');
		go.type = 'button';
		go.className = 'flareo-teaser__open';
		go.setAttribute('aria-label', /* translators: %s: the teaser text. */ t('Open chat: %s', text));
		go.textContent = text;
		teaser.append(go);
		const hold = (on: boolean) => () => {
			held = on || teaser!.matches(':hover') || teaser!.contains(shadow.activeElement);
			countdown(!held);
		};
		teaser.addEventListener('pointerenter', hold(true));
		teaser.addEventListener('pointerleave', hold(false));
		teaser.addEventListener('focusin', hold(true));
		teaser.addEventListener('focusout', () => setTimeout(hold(false))); // after focus has moved
		shadow.insertBefore(teaser, launcher); // before the launcher in tab order
		go.addEventListener('click', () => open()); // the panel's data-open then ends the visit's teaser and pulse
		// Escape on the focused teaser (§8.6, it replaces the ×): hide it for the visit; stop the pulse on this page (v1.15).
		go.addEventListener('keydown', (e) => {
			if (e.key !== 'Escape') return;
			e.preventDefault();
			save({ teaser: 'done' });
			eligible = false;
			setShowing(false);
			stopped = true;
			halt();
			launcher.focus();
		});
	}
	let ready = v0.teaser === 'open'; // still open from the previous page: no new 3 s wait
	const sync = () => {
		if (!teaser || !eligible) return;
		// v1.11.2: wait only for a full-screen wall (data-covered); above a small card the launcher is lifted and the
		// teaser rides along above it.
		const want = ready && !finished() && !host.hasAttribute('data-open') && !host.hasAttribute('data-covered');
		if (want !== showing) setShowing(want);
	};
	// 1.0: the teaser always sits beside the tab, vertically centred on it (CSS), so there is nothing to measure.
	new MutationObserver(sync).observe(host, { attributes: true, attributeFilter: ['data-open', 'data-covered'] });

	// ----- pulse -----
	const reduce = matchMedia('(prefers-reduced-motion: reduce)');
	let next = 0;
	let off = 0;
	let arrived = false; // this page view's one burst has run (or was skipped under hover or focus)
	let stopped = false; // v1.15: opened or Escape on this page view (not stored: the next page pulses again)
	const stop = () => launcher.removeAttribute('data-pulse');
	const canPulse = () => boot.pulse !== false && !reduce.matches && !stopped && !host.hasAttribute('data-open') && document.visibilityState === 'visible';
	const burst = () => {
		next = 0;
		if (arrived || !canPulse()) return; // a hidden tab: visibilitychange schedules it again
		arrived = true;
		if (launcher.matches(':hover') || shadow.activeElement === launcher) return; // the visitor is on it already
		launcher.setAttribute('data-pulse', ''); // removed once the nudge has finished
		clearTimeout(off);
		off = window.setTimeout(stop, 2400);
	};
	function schedule(delay = 1000) {
		if (next || arrived || !canPulse()) return;
		next = window.setTimeout(burst, delay);
	}
	const halt = () => {
		clearTimeout(next);
		next = 0;
		stop();
	};
	launcher.addEventListener('pointerenter', stop);
	launcher.addEventListener('focus', stop);
	document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? schedule() : halt()));
	reduce.addEventListener?.('change', () => (reduce.matches ? halt() : schedule()));

	// Opening the chat (launcher, teaser, or a panel restored from the last page) ends the teaser for this visit and
	// the pulse for this page view (v1.15).
	const onOpen = () => {
		if (!host.hasAttribute('data-open')) return; // closed again: the pulse stays stopped on this page
		save({ opened: 1, teaser: 'done' });
		eligible = false;
		setShowing(false);
		stopped = true;
		halt();
	};
	new MutationObserver(onOpen).observe(host, { attributes: true, attributeFilter: ['data-open'] });

	const begin = () => {
		if (ready) sync();
		else window.setTimeout(() => ((ready = true), sync()), 3000);
		schedule(); // the one burst, on every page load
	};
	if (document.readyState === 'complete') begin();
	else addEventListener('load', begin, { once: true });
}
