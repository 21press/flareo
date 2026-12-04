// A4 unit tests: the citation parser (src/panel/cite.ts), run in Node (no page). One project is enough.
import { expect, test } from '@playwright/test';
import { citeMap, citedIn, cleanSources, splitCites, type CitePart } from '../src/panel/cite';

test.beforeEach(() => test.skip(test.info().project.name !== 'chromium', 'pure functions: run once'));

const A = { n: 1, title: 'Shipping', url: 'https://acme.example/ship/' };
const B = { n: 2, title: 'Duties', url: 'https://acme.example/duties/' };
const KB = { n: 3, title: 'Gift wrapping', url: '' };
const map = citeMap([A, B, KB]);
/** Parts as a readable string: chips become {n}. */
const show = (parts: CitePart[]) => parts.map((p) => (typeof p === 'string' ? p : `{${p.n}}`)).join('');

test('[n] for a known source becomes a chip; text around it stays', () => {
	expect(show(splitCites('Ships in 5 days [1]. Duties at checkout [2].', map))).toBe('Ships in 5 days {1}. Duties at checkout {2}.');
	const parts = splitCites('x [1]', map);
	expect(parts[1]).toEqual({ n: 1, src: A });
});

test('[99] (no such source) is stripped, with the space before it', () => {
	expect(show(splitCites('Ships in 5 days [99].', map))).toBe('Ships in 5 days.');
	expect(show(splitCites('[99] starts here', map))).toBe(' starts here');
	expect(show(splitCites('At checkout [2][99].', map))).toBe('At checkout {2}.');
	expect(show(splitCites('Nothing cited [4] [5].', citeMap()))).toBe('Nothing cited.');
});

test('comma lists keep the known numbers only, once each', () => {
	expect(show(splitCites('See [1, 2].', map))).toBe('See {1}{2}.');
	expect(show(splitCites('See [1,99,2,1].', map))).toBe('See {1}{2}.');
	expect(show(splitCites('See [98, 99].', map))).toBe('See.');
});

test('not markers: 4-digit numbers, words, empty brackets, Markdown links stay text', () => {
	for (const s of ['In [2024] we moved.', 'Press [Enter].', 'Empty [] and [ ].', 'Neg [-1] and [1.5].', 'Spaces [ 1 ] stay.']) expect(show(splitCites(s, map))).toBe(s);
});

test('a knowledge-base source (url "") is a chip too', () => {
	expect(splitCites('Wrapped by hand [3].', map)[1]).toEqual({ n: 3, src: KB });
});

test('streaming: a marker still arriving at the end is held back, a complete one is not', () => {
	expect(show(splitCites('Ships in 5 days [', map, true))).toBe('Ships in 5 days ');
	expect(show(splitCites('Ships in 5 days [1', map, true))).toBe('Ships in 5 days ');
	expect(show(splitCites('Ships in 5 days [1,', map, true))).toBe('Ships in 5 days ');
	expect(show(splitCites('Ships in 5 days [1]', map, true))).toBe('Ships in 5 days {1}');
	// After the stream ends the same text is not trimmed.
	expect(show(splitCites('Ends with [', map))).toBe('Ends with [');
});

test('injection strings stay plain text parts (rendered as text nodes, never HTML)', () => {
	const evil = '<img src=x onerror="window.__pwned=1"> [1] <script>alert(1)</script> [<b>2</b>] [1](javascript:alert(1))';
	const parts = splitCites(evil, map);
	expect(parts.filter((p) => typeof p !== 'string')).toEqual([
		{ n: 1, src: A },
		{ n: 1, src: A },
	]);
	expect(show(parts)).toBe('<img src=x onerror="window.__pwned=1"> {1} <script>alert(1)</script> [<b>2</b>] {1}(javascript:alert(1))');
	// The renderer only ever gets strings and {n, src} objects: no markup is produced here.
	for (const p of parts) expect(typeof p === 'string' || (typeof p.n === 'number' && typeof p.src.title === 'string')).toBe(true);
});

test('cleanSources keeps only well-formed items: integer n 1–999, unique, string title/url, capped', () => {
	const raw = [
		{ n: 1, title: 'ok', url: 'https://a/' },
		{ n: 1, title: 'duplicate', url: 'https://b/' },
		{ n: '2', title: 'string n', url: 'https://c/' },
		{ n: 0, title: 'zero', url: '' },
		{ n: 1000, title: 'too big', url: '' },
		{ n: 2.5, title: 'float', url: '' },
		null,
		'x',
		{ n: 4, title: 7, url: null },
		{ n: 5, title: 'T'.repeat(500), url: 'https://e/' + 'u'.repeat(3000) },
	];
	const out = cleanSources(raw);
	expect(out.map((s) => s.n)).toEqual([1, 4, 5]);
	expect(out[0].title).toBe('ok');
	expect(out[1]).toEqual({ n: 4, title: '', url: '' });
	expect(out[2].title).toHaveLength(200);
	expect(out[2].url).toHaveLength(2000);
	expect(cleanSources(undefined)).toEqual([]);
	expect(cleanSources({ n: 1 })).toEqual([]);
	expect(cleanSources(Array.from({ length: 80 }, (_, i) => ({ n: i + 1, title: '', url: '' })))).toHaveLength(50);
});

test('citeMap: sources ∪ cited, the first list wins for a repeated n; citedIn in first-use order', () => {
	const cited = [{ n: 2, title: 'Other title', url: 'https://x/' }, { n: 12, title: 'Returns', url: 'https://acme.example/returns/' }];
	const m = citeMap([A, B], cited);
	expect([...m.keys()]).toEqual([1, 2, 12]);
	expect(m.get(2)!.title).toBe('Duties');
	expect(citedIn('Returns [12], ship [1], again [12] and [99].', m)).toEqual([12, 1]);
});
