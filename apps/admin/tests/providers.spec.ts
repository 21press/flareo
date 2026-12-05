// Stage 1 A7: the provider screen (Settings → AI agent → Connection; rest-v1 §2, §3.4): Anthropic, OpenAI, Google
// and the OpenAI-compatible profiles, the key by source (wp-config.php, Flareo, Connectors), the model list with
// prices, and "Test connection". Built admin.js against dev/mock-api.ts.
import { expect, test, type Page } from '@playwright/test';

/** The save bar is sticky at the bottom: bring it into view first (Chromium on a phone otherwise hits the content under it). */
const save = async ( p: Page ) => {
	const b = p.getByRole( 'button', { name: 'Save changes' } );
	await b.scrollIntoViewIfNeeded();
	await b.click();
};

const open = async ( p: Page, query = '' ) => {
	await p.goto( `/?screen=settings${ query }#agent` );
	await expect( p.locator( '#flareo-provider' ) ).toBeVisible();
};
const calls = ( p: Page ) => p.evaluate( () => ( window as any ).__kbCalls as { method: string; path: string; data?: any }[] );

const lastSave = async ( p: Page ) => ( await calls( p ) ).filter( ( c ) => c.method === 'POST' && c.path.endsWith( '/admin/settings' ) ).pop()?.data;

test( 'the provider list has Anthropic, OpenAI, Google and OpenAI-compatible @mobile', async ( { page } ) => {
	await open( page );
	const options = await page.locator( '#flareo-provider option' ).evaluateAll( ( o ) => o.map( ( x ) => ( x as HTMLOptionElement ).value ) );
	expect( options.slice( 0, 4 ) ).toEqual( [ 'anthropic', 'openai', 'google', 'compatible' ] );
} );

test( 'Google: models with prices, a key saved as google_key, then Test connection', async ( { page } ) => {
	await open( page );
	await page.locator( '#flareo-provider' ).selectOption( 'google' );
	await expect( page.locator( '#flareo-model option' ).first() ).toHaveText( 'Gemini 3.5 Flash-Lite (gemini-3.5-flash-lite) · $0.1 / $0.4' );
	await page.locator( '#flareo-model' ).selectOption( 'gemini-3.5-pro' );
	await expect( page.getByText( 'Or define P21_FLAREO_GOOGLE_KEY in wp-config.php.' ) ).toBeVisible();
	const test = page.getByRole( 'button', { name: 'Test connection' } );
	await expect( test ).toBeDisabled(); // unsaved changes
	await expect( page.getByText( 'Save your changes first.' ) ).toBeVisible();
	await page.locator( '#flareo-key' ).fill( 'AIzaTEST-1234' );
	await save( page );
	const sent = await lastSave( page );
	expect( sent ).toMatchObject( { provider: 'google', google_model: 'gemini-3.5-pro', google_key: 'AIzaTEST-1234' } );
	await expect( page.locator( '#flareo-key' ) ).toHaveAttribute( 'placeholder', 'Saved (…1234). Type to replace.' );
	await expect( page.locator( '#flareo-key' ) ).toHaveValue( '' ); // never shown again
	await expect( test ).toBeEnabled();
	await test.click();
	await expect( page.getByText( 'Connected. The provider answered in 640 ms.' ) ).toBeVisible();
} );

test( 'Test connection: no key, and a refusal from the provider', async ( { page } ) => {
	await open( page, '&provider=openai' );
	await page.getByRole( 'button', { name: 'Test connection' } ).click();
	await expect( page.getByText( 'There is no API key for this provider yet.' ) ).toBeVisible();
	await open( page, '&provider=anthropic&keys=connectors&test=fail' );
	await page.getByRole( 'button', { name: 'Test connection' } ).click();
	await expect( page.getByText( 'The provider refused: status_401 Invalid API key.' ) ).toBeVisible();
} );

test( 'key from Connectors: shown with its last 4, the field is an optional override @mobile', async ( { page } ) => {
	await open( page, '&provider=anthropic&keys=connectors' );
	await expect( page.locator( '[data-key-source="connectors"]' ) ).toContainText( 'Using the key from WordPress Connectors (…9f3a). Flareo does not store it.' );
	await expect( page.locator( '#flareo-key' ) ).toHaveAttribute( 'placeholder', 'Paste a key to use instead' );
	await expect( page.getByRole( 'button', { name: 'Remove saved key' } ) ).toHaveCount( 0 ); // nothing of ours to remove
} );

test( 'key from wp-config.php: no field, the constant is named', async ( { page } ) => {
	await open( page, '&provider=google&keys=constant' );
	await expect( page.getByText( 'Set by P21_FLAREO_GOOGLE_KEY (…77c1). It wins over any other key.' ) ).toBeVisible();
	await expect( page.locator( '#flareo-key' ) ).toHaveCount( 0 );
} );

test( 'OpenAI-compatible: a preset fills the base URL, Load models fills the list, the profile saves', async ( { page } ) => {
	await open( page );
	await page.locator( '#flareo-provider' ).selectOption( 'compatible' );
	const presets = await page.locator( '#flareo-preset option' ).evaluateAll( ( o ) => o.map( ( x ) => ( x as HTMLOptionElement ).value ) );
	expect( presets ).toEqual( [ '', 'openrouter', 'mistral', 'xai', 'perplexity', 'azure', 'ollama', 'lmstudio', 'custom' ] );
	await page.locator( '#flareo-preset' ).selectOption( 'mistral' );
	await expect( page.locator( '#flareo-base-url' ) ).toHaveValue( 'https://api.mistral.ai/v1' );
	await page.locator( '#flareo-key' ).fill( 'mk-abcd' );
	await save( page );
	expect( await lastSave( page ) ).toMatchObject( { provider: 'compatible', compatible: { preset: 'mistral', base_url: 'https://api.mistral.ai/v1' }, compatible_key: 'mk-abcd' } );
	await expect( page.getByText( 'Not set up yet' ) ).toBeVisible(); // no model yet
	await page.getByRole( 'button', { name: 'Load models' } ).click();
	await expect( page.getByText( '2 models loaded. Start typing to pick one.' ) ).toBeVisible();
	await expect( page.locator( '#flareo-compatible-models option' ) ).toHaveCount( 2 );
	await expect( page.locator( '#flareo-compatible-models option' ).first() ).toHaveAttribute( 'value', 'mistral-large-latest' );
	await page.locator( '#flareo-compatible-model' ).fill( 'mistral-small-latest' );
	await save( page );
	expect( ( await lastSave( page ) ).compatible.model ).toBe( 'mistral-small-latest' );
	await page.getByRole( 'button', { name: 'Test connection' } ).click();
	await expect( page.getByText( 'Connected. The provider answered in 640 ms.' ) ).toBeVisible();
} );

test( 'OpenAI-compatible: Azure asks for the deployment and API version; Ollama needs no key; http only for this machine', async ( { page } ) => {
	await open( page, '&provider=compatible' );
	await page.locator( '#flareo-preset' ).selectOption( 'azure' );
	await expect( page.locator( '#flareo-base-url' ) ).toHaveValue( '' );
	await expect( page.locator( '#flareo-deployment' ) ).toBeVisible();
	await expect( page.locator( '#flareo-api-version' ) ).toHaveAttribute( 'placeholder', '2024-10-21' );
	await expect( page.locator( '#flareo-compatible-model' ) ).toHaveCount( 0 );
	await page.locator( '#flareo-preset' ).selectOption( 'ollama' );
	await expect( page.getByText( 'This service runs on your own server and needs no key.' ) ).toBeVisible();
	await expect( page.locator( '#flareo-key' ) ).toBeVisible(); // still possible, optional
	// Custom is keyless in models.json too, but it can be any host: no "your own server" claim.
	await page.locator( '#flareo-preset' ).selectOption( 'custom' );
	await expect( page.getByText( 'This service runs on your own server and needs no key.' ) ).toHaveCount( 0 );
	await page.locator( '#flareo-base-url' ).fill( 'http://example.com/v1' );
	await save( page );
	await expect( page.getByText( 'The base URL must be https' ) ).toBeVisible();
} );

// D13 (audit M1; WPD #34): the compatible key from wp-config goes to the saved base URL's host. Unlocked, the admin is
// warned and told how to lock it (P21_FLAREO_COMPATIBLE_HOST); locked, the host is named. A saved key is cleared when
// the base URL's host changes, so the screen says so before Save.
test( 'OpenAI-compatible key from wp-config: unlocked warns with the host; locked names it @mobile', async ( { page } ) => {
	await open( page, '&keys=compat-unpinned' );
	const warn = page.locator( '.notice', { hasText: 'P21_FLAREO_COMPATIBLE_HOST' } );
	await expect( warn ).toHaveText( 'This key goes to api.mistral.ai, the base URL saved here, and would follow it if the address changed. Define P21_FLAREO_COMPATIBLE_HOST in wp-config.php to lock the key to that host.' );
	await expect( warn ).toHaveClass( /notice--warning/ );

	await open( page, '&keys=compat-pinned' );
	await expect( page.locator( '.notice', { hasText: 'P21_FLAREO_COMPATIBLE_HOST' } ) ).toHaveCount( 0 );
	await expect( page.getByText( 'Sent only to api.mistral.ai, as P21_FLAREO_COMPATIBLE_HOST requires.' ) ).toBeVisible();
} );

test( 'OpenAI-compatible saved key: a new host says the key will be removed; the hint names P21_FLAREO_COMPATIBLE_HOST', async ( { page } ) => {
	await open( page, '&keys=compat-saved' );
	await expect( page.getByText( /Or define P21_FLAREO_COMPATIBLE_KEY in wp-config\.php, and P21_FLAREO_COMPATIBLE_HOST/ ) ).toBeVisible();
	const note = page.locator( '.notice', { hasText: 'removes the saved key' } );
	await expect( note ).toHaveCount( 0 );
	const url = page.locator( '#flareo-base-url' );
	await url.fill( 'https://api.mistral.ai/v2' ); // same host: the key stays
	await expect( note ).toHaveCount( 0 );
	await url.fill( 'https://openrouter.ai/api/v1' );
	await expect( note ).toBeVisible();
	await page.locator( '#flareo-key' ).fill( 'sk-or-new' ); // a key for the new address: nothing to warn about
	await expect( note ).toHaveCount( 0 );
} );
