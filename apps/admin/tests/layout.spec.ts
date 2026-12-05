// Every admin screen and settings tab fits a phone: nothing widens the page (wide tables scroll in their row).
// A wider page also moves the sticky save bar away from where taps land.
import { expect, test } from '@playwright/test';

for ( const path of [ '/?screen=settings', '/?screen=settings#agent', '/?screen=settings#human', '/?screen=knowledge', '/?screen=conversations' ] ) {
	test( `no sideways scroll: ${ path } @mobile`, async ( { page } ) => {
		await page.goto( path );
		await expect( page.locator( '.plugin__body' ).first() ).toBeVisible();
		await page.waitForLoadState( 'networkidle' );
		const [ sw, w ] = await page.evaluate( () => [ document.documentElement.scrollWidth, window.innerWidth ] );
		expect( sw ).toBeLessThanOrEqual( w );
	} );
}
