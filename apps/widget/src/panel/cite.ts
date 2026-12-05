// A4: inline citations. The model cites with [n], where n numbers a source the server sent (`sources` before the first
// delta, `cited` on done; contracts/rest-v1.md §1.4.1). A marker becomes a chip only when n is in the map; any other
// [n] is dropped. Pure functions, no DOM: the panel turns the parts into vnodes (text nodes only, never innerHTML).
import type { Source } from '../types';

/** One marker or a comma list: [3], [1, 2], [1,2,3]. Up to 5 digits per number: knowledge entries start at 901, or at
 *  the next thousand + 1 when a request has ≥ 900 docs (D5). A 4-digit-plus marker that isn't a source stays text
 *  (a stray [2024]). */
const MARK = /\[(\d{1,5}(?:\s*,\s*\d{1,5})*)\]/g;
const MAX_N = 99999;
/** A marker still arriving at the end of a stream ("…days [", "…days [1", "…days [1,"): hidden until complete. */
const TAIL = /\[[\d,\s]*$/;

export type CitePart = string | { n: number; src: Source };

/** Only well-formed items: n a positive integer, title a string, url a string ('' = a knowledge entry, no link). */
export function cleanSources(raw: unknown): Source[] {
	if (!Array.isArray(raw)) return [];
	const out: Source[] = [];
	const seen = new Set<number>();
	for (const it of raw.slice(0, 50)) {
		if (!it || typeof it !== 'object') continue;
		const { n, title, url } = it as Record<string, unknown>;
		if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_N || seen.has(n)) continue;
		seen.add(n);
		out.push({ n, title: typeof title === 'string' ? title.slice(0, 200) : '', url: typeof url === 'string' ? url.slice(0, 2000) : '' });
	}
	return out;
}

/** n → source, from any number of lists (sources ∪ cited); the first list wins for a repeated n. */
export function citeMap(...lists: (Source[] | undefined)[]): Map<number, Source> {
	const m = new Map<number, Source>();
	for (const l of lists) for (const s of l || []) if (!m.has(s.n)) m.set(s.n, s);
	return m;
}

/**
 * Text split into plain strings and chips. Markers whose numbers aren't all in the map lose those numbers; a marker
 * with none left disappears (with the space before it, so "days [99]." reads "days."). `streaming`: a marker that is
 * still arriving at the very end is held back, so "[1" never flashes on screen.
 */
export function splitCites(text: string, map: Map<number, Source>, streaming = false): CitePart[] {
	if (streaming) text = text.replace(TAIL, '');
	const out: CitePart[] = [];
	let last = 0;
	for (const m of text.matchAll(MARK)) {
		const at = m.index ?? 0;
		const ns = m[1].split(',').map((x) => parseInt(x.trim(), 10));
		const hits = ns.filter((n, i) => map.has(n) && ns.indexOf(n) === i);
		if (!hits.length && ns.some((n) => n > 999)) continue; // "In [2024] we moved." stays as written
		let before = text.slice(last, at);
		if (!hits.length) before = before.replace(/[ \t]+$/, ''); // "days [99]." → "days."
		if (before) out.push(before);
		for (const n of hits) out.push({ n, src: map.get(n)! });
		last = at + m[0].length;
	}
	if (last < text.length) out.push(text.slice(last));
	return out;
}

/** The ns cited in a text, in first-use order (only those in the map). */
export function citedIn(text: string, map: Map<number, Source>): number[] {
	const out: number[] = [];
	for (const part of splitCites(text, map)) if (typeof part !== 'string' && !out.includes(part.n)) out.push(part.n);
	return out;
}

/**
 * The text the Markdown renderer turns into chips: fenced and inline code, Markdown links and bare URLs removed
 * (markdown.tsx renders those without chips), so the order below matches what the reader sees.
 */
export function citableText(text: string): string {
	let fence = false;
	const keep: string[] = [];
	for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
		if (/^\s*```/.test(line)) fence = !fence;
		else if (!fence) keep.push(line);
	}
	return keep
		.join('\n')
		.replace(/`[^`\n]+`/g, ' ')
		.replace(/\[[^\]\n]+\]\([^)\s]+\)/g, ' ')
		.replace(/https?:\/\/[^\s<>()\[\]"'\\]+/g, ' ');
}

/**
 * D5: `n` is the server's internal ID, so chips and cards show 1, 2, 3… instead: sources cited in the text first, in
 * first-use order, then the rest in the map's order (the found-pages cards while streaming, or the sources of an
 * answer that cited none). Returns a copy of the map with `label` set; the keys stay n. A chip keeps its number while
 * a stream arrives (first use never moves). One known gap: in whole mode a source that is only in `cited` isn't a chip
 * until done, so if it is cited before a found page, that page's chip moves up one number at the end.
 */
export function labelCites(text: string, map: Map<number, Source>, streaming = false): Map<number, Source> {
	if (streaming) text = text.replace(TAIL, '');
	const order = citedIn(citableText(text), map);
	for (const n of map.keys()) if (!order.includes(n)) order.push(n);
	const out = new Map<number, Source>();
	order.forEach((n, i) => out.set(n, { ...map.get(n)!, label: i + 1 }));
	return out;
}

/** Sources sorted by their label (unlabelled last, in their own order), for the cards under an answer. */
export function byLabel(items: Source[], labels: Map<number, Source>): Source[] {
	const at = (s: Source) => labels.get(s.n)?.label ?? Infinity;
	return items.map((s) => labels.get(s.n) || s).sort((a, b) => at(a) - at(b));
}
