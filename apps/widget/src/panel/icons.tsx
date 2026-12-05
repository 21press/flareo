// Icons from the 1.0 design set (DSGN21000x, design/v2/final/_src/widget-sheet.mjs): 24px grid, 2px round-cap strokes,
// currentColor; circles and rects written as paths so one <path> draws each. Decorative: the control carries the name.
const P: Record<string, string> = {
	close: 'M6 6l12 12M18 6L6 18',
	back: 'M15 6l-6 6 6 6',
	right: 'M9 6l6 6-6 6',
	send: 'M5 12h14M13 6l6 6-6 6',
	doc: 'M7 3.5h6.5L18 8v12.5H7zM13.5 3.5V8H18M9.75 12.5h5.5M9.75 16h5.5',
	person: 'M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21a8 8 0 0 1 16 0',
	check: 'M5 12.5l4.5 4.5L19 7',
	alert: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 7.5V13M12 16.5v.5',
	newchat: 'M12 5v14M5 12h14',
	clock: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 7v5l3 2',
	mic: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3',
	mail: 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 7l9 6 9-6',
	retry: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
};

export function Icon({ n }: { n: keyof typeof P }) {
	return (
		<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
			<path d={P[n]} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
		</svg>
	);
}
