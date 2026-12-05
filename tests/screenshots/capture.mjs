// The wordpress.org screenshots (readme.txt "== Screenshots =="), from the seeded wp-env site on the test
// provider: no key, no outside call.
//   npx wp-env --config=tests/env/wp-env.json run cli wp eval-file wp-content/plugins/flareo/tests/screenshots/seed.php
//   node tests/screenshots/capture.mjs [outDir=.wordpress-org]
// Env: WP_PORT (default 8899), WPENV_ROOT (the checkout wp-env runs from; default this one), ONLY=1,3 (some shots),
// CHAT_PROVIDER (default mock): the provider the chat shots (1, 4, 5) answer with. A real one (anthropic for the
// listing) needs its key saved on the wp-env site beforehand and outbound HTTP opened to that host only; this
// script never handles a key. Settings are set back to mock at the end either way.
// The site is http://acme.example (seed.php), mapped to localhost:WP_PORT inside this Chromium only.
// Same framing for all: 1280×800 CSS px at 1.5× → 1920×1200 PNG, no browser chrome. 1–3 are whole screens; 4 and 5
// lay real crops at one scale within each shot (4 on #F0F0F1, 5 on the admin canvas), at least 48 px at the sides. Every answer is the chat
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
const BACKDROP = '#f0f0f1';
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
		if ( 'card' === m ) {
			// The section's card starts g px under the sticky pills (the tabs are stuck once scrolled).
			const card = find( h ).closest( '.stack' );
			window.scrollBy( 0, card.getBoundingClientRect().top - tabs.getBoundingClientRect().bottom - g );
			return;
		}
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
		return { clear: Math.round( find( h ).closest( '.stack' ).getBoundingClientRect().top - tabs.getBoundingClientRect().bottom ), next: Math.round( find( n ).getBoundingClientRect().top ) };
	}, [ heading, next ] );
	console.log( `  ${ heading }: its card ${ at.clear } px under the tabs; "${ next }" at ${ at.next } px` );
	if ( at.clear < gap - 1 ) throw new Error( `${ heading }: the section is taller than the frame` );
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

const CHAT = process.env.CHAT_PROVIDER || 'mock';
if ( ! /^[a-z]+$/.test( CHAT ) ) throw new Error( 'CHAT_PROVIDER: a provider id, such as anthropic.' );
const png64 = ( b ) => `data:image/png;base64,${ b.toString( 'base64' ) }`;

let lastFixture = 0;
try {
	setting( `{"provider":"${ CHAT }","scheme":"auto","color_light":"","color_dark":""}` );
	// The seeded month of chats; chats asked only for screenshot 4 are removed after it.
	lastFixture = Number( wp( 'eval', 'global $wpdb; echo (int) $wpdb->get_var( "SELECT MAX(id) FROM " . P21\\Flareo\\Schema::conversations() );' ).trim() );

	// 4. The chat box in light and dark, in your brand colour (readme caption 4): the default flare yellow in light and
	// dark, then the same light chat box in a site's own brand colour (Settings → Chat box → Colours). The same
	// question in each. Each cell is the panel on its own backdrop (the page's content hidden), so its corners and
	// shadow show.
	if ( want( 4 ) ) {
		// DSGN R5 (4a, 4b): each cell is the bottom-right corner of a screen on the same #F0F0F1 page, the panel and
		// the docked tab where the plugin puts them, a question typed in the composer (the send button's brand fill).
		// The cell's right and bottom edges are the screen's edges; the tab sits flush against the right one.
		const PH = 1000;
		const ROOM = 64; // page around the panel, left and top
		const cells = [];
		for ( const [ brand, scheme, label ] of [
			[ '', 'light', 'Light' ],
			[ '', 'dark', 'Dark' ],
			[ '#0f766e', 'light', 'Your brand colour' ],
		] ) {
			setting( `{"scheme":"${ scheme }","color_light":"${ brand }"}` );
			const ctx = await context( scheme, W, PH );
			const page = await ctx.newPage();
			// Asked from the Canada page, like shot 1 (the page is hidden here). From the tracking page itself, Haiku 5.5
			// at times ends a cited answer with the not-in-docs marker, and the panel adds the hand-off card (filed to ARCH).
			await ask( page, '/shipping-to-canada/', [ 'Where can I find the tracking link for my order?' ] );
			await page.locator( '#flareo-q' ).fill( 'Do you ship to Canada?' );
			await page.locator( '#flareo-q' ).blur();
			await page.addStyleTag( { content: `html,body{background:${ BACKDROP }!important}.wp-site-blocks{visibility:hidden!important}` } );
			await page.mouse.move( 2, 2 );
			await page.waitForTimeout( 300 );
			const pb = await page.locator( 'flareo-chat .flareo-panel' ).boundingBox();
			const clip = { x: pb.x - ROOM, y: pb.y - ROOM, width: W - ( pb.x - ROOM ), height: PH - ( pb.y - ROOM ) };
			cells.push( { png: await page.screenshot( { clip } ), w: clip.width, h: clip.height, label } );
			await ctx.close();
		}
		setting( '{"scheme":"auto","color_light":""}' );
		// One scale for the three: they fill the width (48 px sides at least) and leave room for the labels.
		const k = Math.min( ( W - 2 * 56 - 2 * 32 ) / cells.reduce( ( a, c ) => a + c.w, 0 ), ( H - 2 * 56 - 40 ) / cells[ 0 ].h );
		const cell = ( c ) => `<figure><div class="cell" style="width:${ c.w * k }px;height:${ c.h * k }px"><img style="width:${ c.w * k }px;height:${ c.h * k }px" src="${ png64( c.png ) }" alt=""></div><figcaption>${ c.label }</figcaption></figure>`;
		await compose(
			'screenshot-4.png',
			cells.map( cell ).join( '' ),
			'body{gap:32px}figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:12px}.cell{border:1px solid #dcdcde;border-radius:12px;overflow:hidden}figcaption{position:relative;z-index:1}'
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
		// 840 px wide: a narrow desktop layout, so the list's five columns (no wrapped date) fit beside the chart.
		const ctx = await context( 'light', 840 );
		const page = await login( ctx );
		await admin( page, 'page=flareo#agent' );
		await noFreemius( page, 'usage' );
		// The whole Usage control: the switches, the three totals, the chart and the by-model table.
		const u = await page.locator( '.usage' ).first().evaluate( ( e ) => {
			const r = e.getBoundingClientRect();
			return { x: r.left, y: r.top + window.scrollY, width: r.width, height: r.height };
		} );
		const usage = await page.screenshot( { fullPage: true, clip: u } );
		const pad = 20; // the admin card's padding
		const title = 36;
		const cardH = u.height + 2 * pad + title;

		// DSGN R5 (5a, 5b): the list with its page header and views row, cut at a row so its card is as tall as Usage.
		await admin( page, 'page=flareo-conversations' );
		await noFreemius( page, 'conversations' );
		const l = await page.evaluate( ( max ) => {
			const head = document.querySelector( '#flareo-admin .page-header' ).getBoundingClientRect();
			const card = document.querySelector( '#flareo-admin .list-table' ).getBoundingClientRect();
			const rows = [ ...document.querySelectorAll( '#flareo-admin .list-table tbody tr' ) ].map( ( tr ) => tr.getBoundingClientRect().bottom - card.top ).filter( ( b ) => b <= max + 1 );
			return { x: card.left, y: head.top + window.scrollY, width: card.width, height: card.top - head.top + Math.max( ...rows ), rows: rows.length, cardTop: card.top - head.top };
		}, cardH );
		console.log( `  5: ${ l.rows } rows` );
		const list = await page.screenshot( { fullPage: true, clip: { x: l.x, y: l.y, width: l.width, height: l.height } } );
		await ctx.close();
		// One scale: the pair fills the width (56 px sides) or about 76 % of the height, whichever comes first.
		const uw = u.width + 2 * pad;
		const k = Math.min( ( W - 2 * 56 - 24 ) / ( l.width + uw ), ( 0.76 * H ) / l.height );
		await compose(
			'screenshot-5.png',
			`<div class="pair"><div class="list" style="width:${ l.width * k }px;height:${ l.height * k }px"><img style="width:${ l.width * k }px;height:${ l.height * k }px" src="${ png64( list ) }" alt=""></div>` +
				`<div class="card" style="width:${ uw * k }px;height:${ ( l.height - l.cardTop ) * k }px;padding:${ pad * k }px;box-sizing:border-box"><h2 style="height:${ title * k }px">Usage (estimate)</h2><img style="width:${ u.width * k }px;height:${ u.height * k }px" src="${ png64( usage ) }" alt=""></div></div>`,
			// The admin's own canvas and card (base.css): white, 16 px corners, no border. The list's cut edge is rounded.
			`.pair{display:flex;align-items:flex-end;gap:24px}
			.list{border-radius:0 0 ${ 16 * k }px ${ 16 * k }px;overflow:hidden}
			.card{background:#fff;border-radius:${ 16 * k }px;overflow:hidden}
			.card h2{margin:0;font:600 ${ 15 * k }px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#141b3c}`,
			'#f4f1e8'
		);
	}

	// 3. Knowledge: choose what the chatbot reads (Settings → Chatbot → Knowledge: "Answer from" and the index).
	if ( want( 3 ) ) {
		settle();
		const ctx = await context();
		const page = await login( ctx );
		await admin( page, 'page=flareo#agent' );
		await frameSection( page, 'Knowledge', 'Texts', 'card', 14 );
		await shot( page, 'screenshot-3.png' );
		await ctx.close();
	}

	// 2. Settings: connect your AI provider. Anthropic chosen, no key yet: the state an admin starts from.
	if ( want( 2 ) ) {
		setting( '{"provider":"anthropic"}' );
		const ctx = await context();
		const page = await login( ctx );
		await admin( page, 'page=flareo#agent' );
		await frameSection( page, 'Connection', 'Knowledge', 'card', 14 );
		await shot( page, 'screenshot-2.png' );
		await ctx.close();
	}
} finally {
	setting( '{"provider":"mock","scheme":"auto","color_light":"","color_dark":""}' );
	await browser.close();
}
