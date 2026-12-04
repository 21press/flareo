/** WCAG relative luminance of a #rrggbb colour. */
function luminance( hex: string ): number {
	const n = parseInt( hex.slice( 1 ), 16 );
	const c = [ ( n >> 16 ) & 255, ( n >> 8 ) & 255, n & 255 ].map( ( v ) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow( ( s + 0.055 ) / 1.055, 2.4 );
	} );
	return 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];
}

export function ratio( a: string, b: string ): number {
	const [ l1, l2 ] = [ luminance( a ), luminance( b ) ].sort( ( x, y ) => y - x );
	return ( l1 + 0.05 ) / ( l2 + 0.05 );
}

/**
 * The best contrast text on a brand colour gets, with the widget's two text colours
 * (ink #1A120D or #FFFFFF, apps/widget color.ts). Under 4.5 the screen warns.
 */
export function onBrandContrast( brand: string ): number {
	if ( ! /^#[0-9a-fA-F]{6}$/.test( brand ) ) {
		return 21;
	}
	return Math.max( ratio( brand, '#1A120D' ), ratio( brand, '#FFFFFF' ) );
}

/** What the chat box shows when an owner hasn't picked colours: each theme's own (DSGN21000x's tokens, apps/widget
 *  panel/theme.ts and bubble-css.ts). Bold has one look, so only "light". */
export const THEME_DEFAULTS = {
	clean: {
		light: { bg: '#ffffff', text: '#1a1714', brand: '#b8360a' },
		dark: { bg: '#1c1917', text: '#f5f2ee', brand: '#ff7a45' },
	},
	bold: {
		light: { bg: '#ffffff', text: '#1a120d', brand: '#ff5a1f' },
		dark: { bg: '#ffffff', text: '#1a120d', brand: '#ff5a1f' },
	},
} as const;

/** Sigma's old neutral brand defaults: until the server defaults to '', they mean "the theme's colour" (as in the widget). */
export const isLegacyBrand = ( v: string ) => /^#(1d1d1f|f5f5f7)$/i.test( v );

/** Contrast of two #rrggbb colours; 21 when either isn't a full hex value (no warning). */
export function pairContrast( a: string, b: string ): number {
	const ok = ( v: string ) => /^#[0-9a-fA-F]{6}$/.test( v );
	return ok( a ) && ok( b ) ? ratio( a, b ) : 21;
}
