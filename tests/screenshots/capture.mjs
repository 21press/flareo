// The wordpress.org screenshots (readme.txt "== Screenshots =="), from the seeded wp-env site on the test
// provider: no key, no outside call.
//   npx wp-env --config=tests/env/wp-env.json run cli wp eval-file wp-content/plugins/flareo/tests/screenshots/seed.php
//   node tests/screenshots/capture.mjs [outDir=.wordpress-org]
// Env: WP_PORT (default 8899), WPENV_ROOT (the checkout wp-env runs from; default this one), ONLY=1,3 (some shots).
// The site is http://acme.example (seed.php), mapped to localhost:WP_PORT inside this Chromium only.
// Same framing for all: 1280×800 CSS px at 1.5× → 1920×1200 PNG, no browser chrome. 1–3 are whole screens; 4 and 5
// lay real crops on one grid (#F0F0F1, the same scale K, at least 48 px at the sides). Every answer is the test
// provider's real output for the seeded pages; nothing in the plugin's UI is drawn in.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname( fileURLToPath( import.meta.url ) );
const root = resolve( here, '../..' );
const { chromium } = createRequire( join( root, 'apps/admin/package.json' ) )( '@playwright/test' );
const out = resolve( process.argv[ 2 ] || join( root, '.wordpress-org' ) );
const port = process.env.WP_PORT || '8899';
const base = 'http://acme.example';
const envRoot = process.env.WPENV_ROOT || root;
const W = 1280;
const H = 800;
const SCALE = 1.5;
/** The one scale for the composites (4 and 5): three chat panels fit 1280 px with 48 px sides. */
const K = 0.77; // 1.0: the panel is 400 px wide; 5's two admin cards fit side by side
const BACKDROP = '#f0f0f1';
/** Room around a chat panel for its whole shadow (1.0: 0 30px 70px). */
const SHADOW = 110;
const only = process.env.ONLY ? process.env.ONLY.split( ',' ) : null;
const want = ( n ) => ! only || only.includes( String( n ) );
mkdirSync( out, { recursive: true } );

/** WP-CLI on the wp-env site. */
const wp = ( ...args ) => execFileSync( 'npx', [ 'wp-env', '--config=tests/env/wp-env.json', 'run', 'cli', 'wp', ...args ], { cwd: envRoot, stdio: [ 'ignore', 'pipe', 'pipe' ] } ).toString();
/** Background jobs can't loop back on this site (outbound HTTP is off), so run them here until the index is idle. */
function settle() {
	for ( let i = 0; i < 10; i++ ) {
		wp( 'action-scheduler', 'run' );
		if ( wp( 'eval', 'echo wp_json_encode( P21\\Flareo\\Knowledge\\Index::status()["queue"]["running"] );' ).trim() === 'false' ) return;
	}
	throw new Error( 'the index is still rebuilding' );
}
const setting = ( json ) => wp( 'eval', `$r = P21\\Flareo\\Settings::update( json_decode( '${ json }', true ) ); if ( is_wp_error( $r ) ) { echo $r->get_error_message(); exit( 1 ); }` );

const browser = await chromium.launch( { args: [ `--host-resolver-rules=MAP acme.example 127.0.0.1:${ port }` ] } );
const context = ( scheme = 'light', width = W, height = H ) => browser.newContext( { viewport: { width, height }, deviceScaleFactor: SCALE, colorScheme: scheme, reducedMotion: 'reduce' } );

async function login( ctx ) {
	const page = await ctx.newPage();
	await page.goto( `${ base }/wp-login.php` );
	await page.fill( '#user_login', 'admin' );
	await page.fill( '#user_pass', 'password' );
	await Promise.all( [ page.waitForNavigation(), page.click( '#wp-submit' ) ] );
	// A fresh site: the admin skips the usage-data opt-in, as most do (outbound HTTP is off on this site, so the
	// SDK sends nothing). Without it the SDK's "one step away" notice sits on Flareo's screens.
	await page.goto( `${ base }/wp-admin/admin.php?page=flareo&flareo-optin=1`, { waitUntil: 'networkidle' } );
	const skip = page.locator( '#skip_activation' );
	if ( await skip.count() ) await Promise.all( [ page.waitForNavigation(), skip.click() ] );
	// Freemius's other notices are dismissible ("Dismiss", as an admin would): dismissed, so they are out of frame.
	await page.goto( `${ base }/wp-admin/admin.php?page=flareo`, { waitUntil: 'networkidle' } );
	for ( const n of await page.locator( '.fs-notice .fs-close' ).all() ) {
		await Promise.all( [ page.waitForResponse( ( r ) => r.url().includes( 'admin-ajax.php' ) ), n.click() ] );
	}
	return page;
}

/** An admin screen without the live preview's chat (it belongs to the site, not to the settings). */
async function admin( page, path ) {
	await page.goto( `${ base }/wp-admin/admin.php?${ path }`, { waitUntil: 'networkidle' } );
	// The host carries an inline all:initial!important; a later inline declaration still wins.
	await page.waitForTimeout( 500 );
	await page.evaluate( () => document.querySelectorAll( 'flareo-chat' ).forEach( ( h ) => h.style.setProperty( 'visibility', 'hidden', 'important' ) ) );
	await park( page );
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
	// The last question at the top of the chat, so the question, its answer and the sources show together.
	await page.locator( '.flareo-body' ).evaluate( ( body ) => {
		const q = [ ...body.querySelectorAll( '.flareo-msg--visitor' ) ].pop();
		const at = q.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 12;
		body.scrollTop = Math.min( at, body.scrollHeight - body.clientHeight );
	} );
	await page.waitForTimeout( 400 );
}

/**
 * A Settings section framed whole, its heading clear of the sticky tabs. `end`: the frame ends where the next section's
 * heading starts (nothing cut at the bottom). `top`: the heading sits `gap` px under the tabs (nothing cut at the top).
 * Scrolled twice, since the screen can still grow after load.
 */
async function frameSection( page, heading, next, mode = 'end', gap = 28 ) {
	const place = () => page.evaluate( ( [ h, n, vh, m, g ] ) => {
		const find = ( t ) => [ ...document.querySelectorAll( '#wpbody h3' ) ].find( ( e ) => e.textContent.trim() === t );
		const tabs = [ ...document.querySelectorAll( 'nav' ) ].find( ( x ) => x.textContent.includes( 'Human support' ) );
		const y = 'end' === m ? find( n ).getBoundingClientRect().top + window.scrollY - vh - 12 : find( h ).getBoundingClientRect().top + window.scrollY - tabs.getBoundingClientRect().height - 32 - g;
		window.scrollTo( 0, y );
	}, [ heading, next, H, mode, gap ] );
	await place();
	await page.waitForTimeout( 800 );
	await place();
	await page.waitForTimeout( 300 );
	const at = await page.evaluate( ( [ h, n ] ) => {
		const find = ( t ) => [ ...document.querySelectorAll( '#wpbody h3' ) ].find( ( e ) => e.textContent.trim() === t );
		const tabs = [ ...document.querySelectorAll( 'nav' ) ].find( ( x ) => x.textContent.includes( 'Human support' ) );
		return { clear: Math.round( find( h ).getBoundingClientRect().top - tabs.getBoundingClientRect().bottom ), next: Math.round( find( n ).getBoundingClientRect().top ) };
	}, [ heading, next ] );
	console.log( `  ${ heading }: ${ at.clear } px under the tabs; "${ next }" at ${ at.next } px` );
	if ( at.clear < 16 ) throw new Error( `${ heading }: the section is taller than the frame` );
	await park( page );
}

async function shot( page, file ) {
	await noFreemius( page, file );
	await page.screenshot( { path: join( out, file ) } );
	console.log( 'wrote', join( out, file ) );
}

/** Render a 1280×800 composite page (on the backdrop, flex-centred) and save it. */
async function compose( file, body, css, bg = BACKDROP ) {
	const ctx = await context();
	const page = await ctx.newPage();
	await page.setContent( `<!doctype html><html><head><style>
		body{margin:0;width:${ W }px;height:${ H }px;background:${ bg };font:500 15px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#3c434a;display:flex;align-items:center;justify-content:center;gap:24px}
		img{display:block}
		${ css }
	</style></head><body>${ body }</body></html>` );
	await page.waitForLoadState( 'load' );
	const box = await page.evaluate( () => { const r = [ ...document.body.children ].map( ( e ) => e.getBoundingClientRect() ); return [ Math.round( Math.min( ...r.map( ( x ) => x.left ) ) ), Math.round( Math.max( ...r.map( ( x ) => x.right ) ) ) ]; } );
	if ( box[ 0 ] < 48 || W - box[ 1 ] < 48 ) throw new Error( `${ file }: side margins ${ box[ 0 ] } / ${ W - box[ 1 ] } px, under 48` );
	await page.screenshot( { path: join( out, file ) } );
	console.log( 'wrote', join( out, file ), `(sides ${ box[ 0 ] } / ${ W - box[ 1 ] } px)` );
	await ctx.close();
}

const png64 = ( b ) => `data:image/png;base64,${ b.toString( 'base64' ) }`;

let lastFixture = 0;
try {
	setting( '{"provider":"mock","scheme":"auto","color_light":"","color_dark":""}' );
	// The seeded month of chats; chats asked only for screenshot 4 are removed after it.
	lastFixture = Number( wp( 'eval', 'global $wpdb; echo (int) $wpdb->get_var( "SELECT MAX(id) FROM " . P21\\Flareo\\Schema::conversations() );' ).trim() );

	// 4. The chat box in light and dark, in your brand colour (readme caption 4): the default flare yellow in light and
	// dark, then the same light chat box in a site's own brand colour (Settings → Chat box → Colours). The same
	// question in each. Each cell is the panel on its own backdrop (the page's content hidden), so its corners and
	// shadow show.
	if ( want( 4 ) ) {
		const cells = [];
		for ( const [ brand, scheme, label, bg ] of [
			[ '', 'light', 'Light', BACKDROP ],
			[ '', 'dark', 'Dark', '#0b0a09' ],
			[ '#0f766e', 'light', 'Your brand colour', BACKDROP ],
		] ) {
			setting( `{"scheme":"${ scheme }","color_light":"${ brand }"}` );
			// A taller page, and the panel moved in from the corner (framing only), so no edge cuts its shadow.
			const ctx = await context( scheme, W, 1000 );
			const page = await ctx.newPage();
			await ask( page, '/order-tracking/', [ 'Where can I find the tracking link for my order?' ] );
			await page.locator( 'flareo-chat' ).evaluate( ( h ) => {
				const st = document.createElement( 'style' );
				st.textContent = '.flareo-panel{inset-inline-end:160px!important;bottom:160px!important;animation:none!important}';
				h.shadowRoot.append( st );
			} );
			await page.waitForTimeout( 200 );
			// The panel alone on a transparent page, with room for its whole shadow; the launcher is left out.
			await page.addStyleTag( { content: 'html,body{background:transparent!important}.wp-site-blocks{visibility:hidden!important}' } );
			await page.locator( 'flareo-chat .flareo-launcher' ).evaluate( ( el ) => ( el.style.visibility = 'hidden' ) );
			const pb = await page.locator( 'flareo-chat .flareo-panel' ).boundingBox();
			const x = pb.x - SHADOW;
			const y = pb.y - SHADOW;
			if ( x < 0 || y < 0 || pb.x + pb.width + SHADOW > W || pb.y + pb.height + SHADOW > 1000 ) throw new Error( `4 (${ label }): the shadow room leaves the page` );
			const clip = { x, y, width: pb.width + 2 * SHADOW, height: pb.height + 2 * SHADOW };
			cells.push( { png: await page.screenshot( { clip, omitBackground: true } ), w: pb.width, h: pb.height, dx: pb.x - x, dy: pb.y - y, cw: clip.width, label, dark: bg !== BACKDROP } );
			await ctx.close();
		}
		setting( '{"scheme":"auto","color_light":""}' );
		// Each cell is the panel plus 16 px; the shadow may spread past it. Dark sits on a dark site colour.
		const cell = ( c ) => `<figure><div class="cell${ c.dark ? ' dark' : '' }" style="width:${ ( c.w + 32 ) * K }px;height:${ ( c.h + 32 ) * K }px"><img style="left:${ ( 16 - c.dx ) * K }px;top:${ ( 16 - c.dy ) * K }px;width:${ c.cw * K }px" src="${ png64( c.png ) }" alt=""></div><figcaption>${ c.label }</figcaption></figure>`;
		await compose(
			'screenshot-4.png',
			cells.map( cell ).join( '' ),
			'figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:8px}.cell{position:relative}.cell img{position:absolute;max-width:none}.cell.dark{background:#0b0a09;border-radius:12px;overflow:hidden}figcaption{position:relative;z-index:1}'
		);
		// These chats were only for the looks: not in the Conversations screenshot.
		wp( 'eval', `$r = new P21\\Flareo\\Conversations\\Repository(); global $wpdb; $r->delete( array_map( "intval", $wpdb->get_col( "SELECT id FROM " . P21\\Flareo\\Schema::conversations() . " WHERE id > ${ lastFixture }" ) ) );` );
	}

	// 1. A visitor's answer with the pages it came from.
	if ( want( 1 ) ) {
		const ctx = await context();
		const page = await ctx.newPage();
		await ask( page, '/shipping-to-canada/', [ 'Where can I find the tracking link for my order?' ] );
		await shot( page, 'screenshot-1.png' );
		await ctx.close();
	}

	// 5. Conversations and daily usage: today's visitors ask (on top of the seeded month), then the list and the
	// usage chart as two cards of one height on the grid. The list is cut at a row boundary; the usage card has its
	// title on top (on the screen it is the row's label, to the left).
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
		// 840 px wide: a narrow desktop layout, so the list's five columns (no wrapped date) fit beside the chart at K.
		const ctx = await context( 'light', 840 );
		const page = await login( ctx );
		await admin( page, 'page=flareo#agent' );
		await noFreemius( page, 'usage' );
		// The period and metric switches, the three totals and the chart; not the numbers table under it.
		const u = await page.locator( '.usage' ).first().evaluate( ( e ) => {
			const r = e.getBoundingClientRect();
			const c = e.querySelector( '.usage__chart' ).getBoundingClientRect();
			return { x: r.left, y: r.top + window.scrollY, width: r.width, height: c.bottom - r.top };
		} );
		const usage = await page.screenshot( { fullPage: true, clip: u } );
		const pad = 20; // the admin card's padding
		const title = 36;
		const cardH = u.height + 2 * pad + title;

		await admin( page, 'page=flareo-conversations' );
		await noFreemius( page, 'conversations' );
		const l = await page.locator( '.list-table' ).first().evaluate( ( card, max ) => {
			const r = card.getBoundingClientRect();
			const top = r.top + window.scrollY;
			const rows = [ ...card.querySelectorAll( 'tbody tr' ) ].map( ( tr ) => tr.getBoundingClientRect().bottom + window.scrollY - top ).filter( ( b ) => b <= max - 2 );
			return { x: r.left, y: top, width: r.width, height: Math.max( ...rows ) };
		}, cardH );
		const list = await page.screenshot( { fullPage: true, clip: l } );
		await ctx.close();
		await compose(
			'screenshot-5.png',
			`<div class="card" style="width:${ l.width * K }px;height:${ cardH * K }px"><img style="width:${ l.width * K }px;height:${ l.height * K }px" src="${ png64( list ) }" alt=""></div>` +
				`<div class="card" style="width:${ ( u.width + 2 * pad ) * K }px;height:${ cardH * K }px;padding:${ pad * K }px;box-sizing:border-box"><h2 style="height:${ title * K }px">Usage (estimate)</h2><img style="width:${ u.width * K }px;height:${ u.height * K }px" src="${ png64( usage ) }" alt=""></div>`,
			// The admin's own canvas and card (base.css): white, 16 px corners, no border.
			`.card{background:#fff;border-radius:${ 16 * K }px;overflow:hidden;box-sizing:content-box}
			.card h2{margin:0;font:600 ${ 15 * K }px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#141b3c}`,
			'#f4f1e8'
		);
	}

	// 3. Knowledge: choose what the chatbot reads (Settings → Chatbot → Knowledge: "Answer from" and the index).
	if ( want( 3 ) ) {
		settle();
		const ctx = await context();
		const page = await login( ctx );
		await admin( page, 'page=flareo#agent' );
		await frameSection( page, 'Knowledge', 'Texts', 'top', 38 );
		await shot( page, 'screenshot-3.png' );
		await ctx.close();
	}

	// 2. Settings: connect your AI provider. Anthropic chosen, no key yet: the state an admin starts from.
	if ( want( 2 ) ) {
		setting( '{"provider":"anthropic"}' );
		const ctx = await context();
		const page = await login( ctx );
		await admin( page, 'page=flareo#agent' );
		await frameSection( page, 'Connection', 'Knowledge', 'top', 28 );
		await shot( page, 'screenshot-2.png' );
		await ctx.close();
	}
} finally {
	setting( '{"provider":"mock","scheme":"auto","color_light":"","color_dark":""}' );
	await browser.close();
}
