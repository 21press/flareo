// The wordpress.org screenshots (readme.txt "== Screenshots =="), from the seeded wp-env site on the test
// provider: no key, no outside call.
//   npx wp-env --config=tests/env/wp-env.json run cli wp eval-file wp-content/plugins/flareo/tests/screenshots/seed.php
//   node tests/screenshots/capture.mjs [outDir=.wordpress-org]
// Env: WP_BASE (default http://localhost:8899), WPENV_ROOT (the checkout wp-env runs from; default this one),
// ONLY=1,3 (some shots). Same framing for all: Chromium, 1280×800 CSS px at 1.5× → 1920×1200 PNG, no browser
// chrome. Every answer is the test provider's real output for the seeded pages; nothing is drawn in.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname( fileURLToPath( import.meta.url ) );
const root = resolve( here, '../..' );
const { chromium } = createRequire( join( root, 'apps/admin/package.json' ) )( '@playwright/test' );
const out = resolve( process.argv[ 2 ] || join( root, '.wordpress-org' ) );
const base = process.env.WP_BASE || 'http://localhost:8899';
const envRoot = process.env.WPENV_ROOT || root;
const W = 1280;
const H = 800;
const SCALE = 1.5;
const only = process.env.ONLY ? process.env.ONLY.split( ',' ) : null;
const want = ( n ) => ! only || only.includes( String( n ) );
mkdirSync( out, { recursive: true } );

/** WP-CLI on the wp-env site. */
const wp = ( ...args ) => execFileSync( 'npx', [ 'wp-env', '--config=tests/env/wp-env.json', 'run', 'cli', 'wp', ...args ], { cwd: envRoot, stdio: [ 'ignore', 'pipe', 'pipe' ] } ).toString();
const setting = ( json ) => wp( 'eval', `$r = P21\\Flareo\\Settings::update( json_decode( '${ json }', true ) ); if ( is_wp_error( $r ) ) { echo $r->get_error_message(); exit( 1 ); }` );

const browser = await chromium.launch();
const context = ( scheme = 'light' ) => browser.newContext( { viewport: { width: W, height: H }, deviceScaleFactor: SCALE, colorScheme: scheme, reducedMotion: 'reduce' } );

async function login( ctx ) {
	const page = await ctx.newPage();
	await page.goto( `${ base }/wp-login.php` );
	await page.fill( '#user_login', 'admin' );
	await page.fill( '#user_pass', 'password' );
	await Promise.all( [ page.waitForNavigation(), page.click( '#wp-submit' ) ] );
	// Freemius's opt-in notice is dismissible ("Dismiss", as an admin would): dismissed, so it is out of frame.
	await page.goto( `${ base }/wp-admin/admin.php?page=flareo`, { waitUntil: 'networkidle' } );
	for ( const n of await page.locator( '.fs-notice .fs-close' ).all() ) {
		await Promise.all( [ page.waitForResponse( ( r ) => r.url().includes( 'admin-ajax.php' ) ), n.click() ] );
	}
	return page;
}

/** The pointer on the empty middle of the admin bar: no hover menu, no tooltip. */
const park = ( page ) => page.mouse.move( W / 2, 16 );

async function noFreemius( page, name ) {
	if ( await page.locator( '.fs-notice, .fs-slug-flareo' ).count() ) throw new Error( `${ name }: a Freemius notice is on screen` );
}

/** Open the chat on a page and ask; returns when every answer is complete. */
async function ask( page, path, questions ) {
	await page.goto( `${ base }${ path }` );
	await page.locator( 'flareo-chat .flareo-launcher' ).click();
	const bot = page.locator( '.flareo-option--bot' );
	await bot.or( page.locator( '#flareo-q' ) ).first().waitFor();
	if ( await bot.isVisible() ) await bot.click();
	for ( const [ i, q ] of questions.entries() ) {
		await page.locator( '#flareo-q' ).fill( q );
		await page.locator( '#flareo-q' ).press( 'Enter' );
		await page.locator( '.flareo-log .flareo-msg--ai:not(.flareo-msg--intro)' ).nth( i ).waitFor( { timeout: 20000 } );
		await page.locator( '.flareo-stream' ).waitFor( { state: 'detached', timeout: 20000 } );
	}
	await page.locator( '#flareo-q' ).blur();
	await page.mouse.move( 2, 2 );
	// The end of the chat: the answer and its sources. The questions below are picked so their answer also
	// leaves the question in view and the chat's greeting just out of it.
	await page.locator( '.flareo-body' ).evaluate( ( body ) => ( body.scrollTop = body.scrollHeight ) );
	await page.waitForTimeout( 400 );
}

/** Close the live preview's chat (it opens on Settings) and scroll this heading under the admin bar. */
async function scrollTo( page, heading ) {
	const panel = page.locator( 'flareo-chat .flareo-panel' );
	if ( await panel.isVisible().catch( () => false ) ) {
		await page.locator( 'flareo-chat .flareo-launcher' ).click();
		await panel.waitFor( { state: 'hidden' } );
	}
	await page.getByRole( 'heading', { name: heading, exact: true } ).first().evaluate( ( el ) => window.scrollBy( 0, el.getBoundingClientRect().top - 80 ) );
	await park( page );
	await page.waitForTimeout( 300 );
}

async function shot( page, file ) {
	await noFreemius( page, file );
	await page.screenshot( { path: join( out, file ) } );
	console.log( 'wrote', join( out, file ) );
}

async function frame( page, name ) {
	await noFreemius( page, name );
	return page.screenshot();
}

/** Admin cards side by side on one 1280×800 frame, at one scale that fits them all, and save it. */
async function stack( file, pngs ) {
	const ctx = await context();
	const page = await ctx.newPage();
	const sizes = pngs.map( ( p ) => ( { w: p.readUInt32BE( 16 ) / SCALE, h: p.readUInt32BE( 20 ) / SCALE } ) ); // PNG IHDR.
	const gap = 24;
	const k = Math.min( 1, ( W - 64 - gap * ( pngs.length - 1 ) ) / sizes.reduce( ( n, x ) => n + x.w, 0 ), ( H - 64 ) / Math.max( ...sizes.map( ( x ) => x.h ) ) );
	const imgs = pngs.map( ( p, i ) => `<img style="width:${ sizes[ i ].w * k }px" src="data:image/png;base64,${ p.toString( 'base64' ) }" alt="">` ).join( '' );
	await page.setContent( `<!doctype html><html><head><style>
		body{margin:0;width:${ W }px;height:${ H }px;background:#f0f0f1;display:flex;align-items:center;justify-content:center;gap:${ gap }px}
		img{display:block;height:auto;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,.14)}
	</style></head><body>${ imgs }</body></html>` );
	await page.waitForLoadState( 'load' );
	await page.screenshot( { path: join( out, file ) } );
	console.log( 'wrote', join( out, file ), `(scale ${ k.toFixed( 2 ) })` );
	await ctx.close();
}

/** Lay PNGs out on one 1280×800 frame (1.5×) with captions, and save it. */
async function composite( file, cells ) {
	const ctx = await context();
	const page = await ctx.newPage();
	const figs = cells.map( ( c ) => `<figure><img style="height:${ c.height }px" src="data:image/png;base64,${ c.png.toString( 'base64' ) }" alt=""><figcaption>${ c.label }</figcaption></figure>` ).join( '' );
	await page.setContent( `<!doctype html><html><head><style>
		body{margin:0;width:${ W }px;height:${ H }px;background:#f0f0f1;font:500 15px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#3c434a;display:flex;align-items:center;justify-content:center;gap:${ cells.length > 2 ? 22 : 24 }px}
		figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:12px}
		img{display:block;width:auto;max-width:${ Math.floor( ( W - 80 ) / cells.length ) }px;border-radius:12px;box-shadow:0 1px 4px rgba(0,0,0,.14)}
	</style></head><body>${ figs }</body></html>` );
	await page.waitForLoadState( 'load' );
	await page.screenshot( { path: join( out, file ) } );
	console.log( 'wrote', join( out, file ) );
	await ctx.close();
}

try {
	setting( '{"provider":"mock","theme":"clean"}' );

	// 4. The Clean and Bold themes: Clean in light and dark; Bold has one look on light and dark sites
	// (apps/widget/src/panel/theme.ts: "Bold is always data-scheme=light").
	if ( want( 4 ) ) {
		const cells = [];
		// Bold's larger type needs the one-line question for the same framing.
		for ( const [ theme, scheme, label, q ] of [
			[ 'clean', 'light', 'Clean · light', 'How do I track my order once it has shipped?' ],
			[ 'clean', 'dark', 'Clean · dark', 'How do I track my order once it has shipped?' ],
			[ 'bold', 'light', 'Bold', 'How do I track my order?' ],
		] ) {
			setting( `{"theme":"${ theme }","scheme":"${ scheme }"}` );
			const ctx = await context( scheme );
			const page = await ctx.newPage();
			await ask( page, '/order-tracking/', [ q ] );
			const png = await page.screenshot( { clip: await page.locator( 'flareo-chat .flareo-panel' ).boundingBox() } );
			cells.push( { png, height: 660, label } );
			await ctx.close();
		}
		setting( '{"theme":"clean","scheme":"auto"}' );
		await composite( 'screenshot-4.png', cells );
		// These chats were only for the themes: not in the Conversations screenshot.
		wp( 'eval', '$r = new P21\\Flareo\\Conversations\\Repository(); global $wpdb; $r->delete( array_map( "intval", $wpdb->get_col( "SELECT id FROM " . P21\\Flareo\\Schema::conversations() ) ) );' );
	}

	// 1. A visitor's answer with the pages it came from.
	if ( want( 1 ) ) {
		const ctx = await context();
		const page = await ctx.newPage();
		await ask( page, '/shipping-to-canada/', [ 'Where can I find the tracking link for my order?' ] );
		await shot( page, 'screenshot-1.png' );
		await ctx.close();
	}

	// 5. Conversations and daily usage: a few more visitors ask, then the list and the usage chart.
	if ( want( 5 ) ) {
		for ( const [ path, qs ] of [
			[ '/duties-and-taxes/', [ 'Do I pay duties on an order to Canada?' ] ],
			[ '/', [ 'How much is gift wrapping?', 'Can you add a note?' ] ],
			[ '/care-guide/', [ 'Are your mugs dishwasher safe?' ] ],
			[ '/', [ 'When are you open for support?' ] ],
		] ) {
			const ctx = await context();
			await ask( await ctx.newPage(), path, qs );
			await ctx.close();
		}
		const ctx = await context();
		const page = await login( ctx );
		await page.goto( `${ base }/wp-admin/admin.php?page=flareo-conversations`, { waitUntil: 'networkidle' } );
		await park( page );
		await noFreemius( page, 'conversations' );
		const list = await page.locator( 'section.card', { has: page.locator( 'table' ) } ).first().screenshot();
		await page.goto( `${ base }/wp-admin/admin.php?page=flareo#agent`, { waitUntil: 'networkidle' } );
		await scrollTo( page, 'Pricing and cost' );
		await noFreemius( page, 'usage' );
		const usage = await page.locator( 'div.setting', { hasText: 'Usage (estimate)' } ).first().screenshot();
		await ctx.close();
		await stack( 'screenshot-5.png', [ list, usage ] );
	}

	// 3. Knowledge: choose what the chatbot reads.
	if ( want( 3 ) ) {
		const ctx = await context();
		const page = await login( ctx );
		await page.goto( `${ base }/wp-admin/admin.php?page=flareo-knowledge`, { waitUntil: 'networkidle' } );
		await scrollTo( page, 'Knowledge' );
		await shot( page, 'screenshot-3.png' );
		await ctx.close();
	}

	// 2. Settings: connect your AI provider. Anthropic chosen, no key yet: the state an admin starts from.
	if ( want( 2 ) ) {
		setting( '{"provider":"anthropic"}' );
		const ctx = await context();
		const page = await login( ctx );
		await page.goto( `${ base }/wp-admin/admin.php?page=flareo#agent`, { waitUntil: 'networkidle' } );
		await scrollTo( page, 'Connection' );
		await shot( page, 'screenshot-2.png' );
		await ctx.close();
	}
} finally {
	setting( '{"provider":"mock","theme":"clean","scheme":"auto"}' );
	await browser.close();
}
