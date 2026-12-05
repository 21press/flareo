// The review ask (owner, 1.0): one notice, after the 50th answer, on Flareo AI's own screens. Three choices, each
// hides it at once and posts its choice; "Leave a review" is a link to wp.org in a new tab (no call from PHP).
import { expect, test } from '@playwright/test';

const calls = ( page: import( '@playwright/test' ).Page ) =>
	page.evaluate( () => ( window as any ).__kbCalls.filter( ( c: any ) => /\/admin\/notices\//.test( c.path ) ).map( ( c: any ) => `${ c.method } ${ c.path } ${ JSON.stringify( c.data ?? null ) }` ) );

test( 'the ask shows the count, a review link in a new tab and two plain buttons; no close X @mobile', async ( { page } ) => {
	await page.goto( '/?screen=knowledge&notices=review' );
	const n = page.locator( '[data-notice="review"]' );
	await expect( n ).toContainText( 'answered 63 visitor questions' );
	const link = n.getByRole( 'link', { name: 'Leave a review (opens in a new tab)' } );
	await expect( link ).toHaveAttribute( 'href', 'https://wordpress.org/support/plugin/flareo/reviews/#new-post' );
	await expect( link ).toHaveAttribute( 'target', '_blank' );
	await expect( link ).toHaveAttribute( 'rel', /noopener/ );
	await expect( n.getByRole( 'button', { name: 'Maybe later' } ) ).toBeVisible();
	await expect( n.getByRole( 'button', { name: "Don't ask again" } ) ).toBeVisible();
	await expect( n.getByRole( 'button', { name: 'Dismiss this notice' } ) ).toHaveCount( 0 );
} );

for ( const [ label, choice ] of [ [ 'Maybe later', 'later' ], [ "Don't ask again", 'never' ] ] ) {
	test( `"${ label }" hides the ask and posts choice ${ choice }`, async ( { page } ) => {
		await page.goto( '/?screen=knowledge&notices=review' );
		await page.locator( '[data-notice="review"]' ).getByRole( 'button', { name: label } ).click();
		await expect( page.locator( '[data-notice="review"]' ) ).toHaveCount( 0 );
		expect( await calls( page ) ).toEqual( [ `POST /p21-flareo/v1/admin/notices/review/dismiss {"choice":"${ choice }"}` ] );
	} );
}

test( '"Leave a review" opens wp.org and ends the ask (choice review)', async ( { page, context } ) => {
	await context.route( 'https://wordpress.org/**', ( r ) => r.fulfill( { status: 200, body: 'ok' } ) );
	await page.goto( '/?screen=knowledge&notices=review' );
	const popup = page.waitForEvent( 'popup' );
	await page.locator( '[data-notice="review"]' ).getByRole( 'link', { name: /Leave a review/ } ).click();
	await ( await popup ).close();
	await expect( page.locator( '[data-notice="review"]' ) ).toHaveCount( 0 );
	expect( await calls( page ) ).toEqual( [ 'POST /p21-flareo/v1/admin/notices/review/dismiss {"choice":"review"}' ] );
} );
