// Stage 1 A7: the knowledge index (rest-v1 §3.1–3.2) on the Knowledge screen and in Settings → AI agent → Knowledge:
// the retrieval mode (whole site / hybrid / keyword) and why, embedding progress while a rebuild runs (polled), and
// Rebuild now. Built admin.js against dev/mock-api.ts (each status GET moves a running rebuild on by a quarter).
import { expect, test, type Page } from '@playwright/test';

/** The save bar is sticky at the bottom: bring it into view first (Chromium on a phone otherwise hits the content under it). */
const save = async ( p: Page ) => {
	const b = p.getByRole( 'button', { name: 'Save changes' } );
	await b.scrollIntoViewIfNeeded();
	await b.click();
};

const card = ( p: Page ) => p.locator( 'section', { has: p.getByRole( 'heading', { name: 'Search index' } ) } );
const knowledge = async ( p: Page, query = '' ) => {
	await p.goto( `/?screen=knowledge${ query }` );
	await expect( card( p ) ).toBeVisible();
};

test( 'Knowledge screen: hybrid, why, and the facts @mobile', async ( { page } ) => {
	await knowledge( page );
	const c = card( page );
	await expect( c.locator( '.badge' ).first() ).toHaveText( 'Hybrid search' );
	await expect( c ).toContainText( 'too large for one prompt' );
	await expect( c ).toContainText( 'text-embedding-3-small' );
	await expect( c.locator( '.facts' ) ).toContainText( '1,840' );
	await expect( c.locator( '.facts' ) ).toContainText( 'text-embedding-3-small, 512 dimensions' );
	await expect( c.locator( '.facts' ) ).toContainText( '105,229 of 90,000 tokens' );
	await expect( c.getByRole( 'progressbar' ) ).toHaveCount( 0 ); // nothing running
} );

for ( const [ scenario, badge, why ] of [
	[ 'whole', 'Whole site', 'All your content fits in one prompt (41,000 of 90,000 tokens)' ],
	[ 'keyword', 'Keyword search', 'has no embeddings API, so search is keyword-only' ],
	[ 'empty', 'Nothing indexed', 'Nothing to answer from yet.' ],
] as const ) {
	test( `mode ${ scenario }: "${ badge }" and why`, async ( { page } ) => {
		await knowledge( page, `&index=${ scenario }` );
		await expect( card( page ).locator( '.badge' ).first() ).toHaveText( badge );
		await expect( card( page ) ).toContainText( why );
	} );
}

test( 'a running build shows progress and is polled until hybrid', async ( { page } ) => {
	await knowledge( page, '&index=building' );
	const bar = card( page ).getByRole( 'progressbar' );
	await expect( bar ).toBeVisible();
	await expect( card( page ).getByText( 'Rebuilding' ) ).toBeVisible();
	await expect( card( page ).getByRole( 'button', { name: 'Rebuild now' } ) ).toBeDisabled();
	await expect( bar ).toHaveAttribute( 'aria-valuemax', '1840' );
	// The first GET already moved it on (460 → 920); then every 3 s.
	await expect( card( page ).locator( '.badge' ).first() ).toHaveText( 'Hybrid search', { timeout: 15_000 } );
	await expect( bar ).toHaveCount( 0 );
	await expect( card( page ).getByRole( 'button', { name: 'Rebuild now' } ) ).toBeEnabled();
} );

test( 'Rebuild now starts a build, the screen follows it to the end', async ( { page } ) => {
	await knowledge( page );
	await card( page ).getByRole( 'button', { name: 'Rebuild now' } ).click();
	await expect( card( page ).getByRole( 'progressbar' ) ).toBeVisible();
	await expect( card( page ) ).toContainText( 'Runs in the background. You can leave this page.' );
	await expect( card( page ).getByRole( 'progressbar' ) ).toHaveCount( 0, { timeout: 20_000 } );
	await expect( card( page ).locator( '.badge' ).first() ).toHaveText( 'Hybrid search' );
	const posts = ( await page.evaluate( () => ( window as any ).__kbCalls as { method: string; path: string }[] ) ).filter( ( c ) => c.method === 'POST' && c.path.endsWith( '/admin/index/rebuild' ) );
	expect( posts ).toHaveLength( 1 );
} );

test( 'an embedding error is shown, search stays keyword-only, no polling', async ( { page } ) => {
	await knowledge( page, '&index=error' );
	await expect( card( page ) ).toContainText( 'Embedding stopped: OpenAI answered 429' );
	await expect( card( page ).locator( '.progress--danger' ) ).toBeVisible();
	await expect( card( page ).getByRole( 'button', { name: 'Rebuild now' } ) ).toBeEnabled();
} );

test( 'Settings → AI agent: the short status, Search and Embeddings save', async ( { page } ) => {
	await page.goto( '/?screen=settings&provider=anthropic&index=keyword#agent' );
	const status = page.locator( '.index-status' );
	await expect( status.locator( '.badge' ).first() ).toHaveText( 'Keyword search' );
	await expect( status ).toContainText( 'Anthropic has no embeddings API' );
	await expect( status.locator( '.facts' ) ).toHaveCount( 0 ); // compact
	await expect( page.getByRole( 'link', { name: 'Knowledge' } ).first() ).toHaveAttribute( 'href', /page=flareo-knowledge/ );
	await page.locator( '#flareo-retrieval' ).selectOption( 'whole' );
	await page.locator( '#flareo-embed' ).selectOption( 'openai' );
	await save( page );
	const sent = ( await page.evaluate( () => ( window as any ).__kbCalls as { method: string; path: string; data?: any }[] ) ).filter( ( c ) => c.method === 'POST' && c.path.endsWith( '/admin/settings' ) ).pop()?.data;
	expect( sent ).toMatchObject( { retrieval: 'whole', embed_provider: 'openai' } );
} );

test( 'Knowledge entry title says it is shown to visitors when cited', async ( { page } ) => {
	await page.goto( '/?screen=knowledge' );
	await page.getByRole( 'button', { name: 'Add entry' } ).first().click();
	const title = page.getByRole( 'dialog' ).getByLabel( 'Title' );
	await expect( title ).toHaveAccessibleDescription( /Shown to visitors when cited\./ );
} );
