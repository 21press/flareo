// The maker's card (§19.3 item 6, in the Settings aside), after the publisher change: "Made by AnalogWP", one link to analogwp.com that
// opens in a new tab and says so to screen readers. No older publisher name anywhere on the screen.
import { expect, test } from '@playwright/test';

for ( const path of [ '/?screen=settings', '/?screen=settings#agent', '/?screen=settings#human' ] ) {
	test( `the maker card names AnalogWP and links to analogwp.com: ${ path } @mobile`, async ( { page } ) => {
		await page.goto( path );
		const card = page.locator( 'section.card', { has: page.getByRole( 'heading', { name: 'Made by AnalogWP' } ) } );
		await expect( card ).toBeVisible();
		const link = card.getByRole( 'link', { name: 'analogwp.com (opens in a new tab)' } );
		await expect( link ).toHaveAttribute( 'href', 'https://analogwp.com/' );
		await expect( link ).toHaveAttribute( 'target', '_blank' );
		await expect( link ).toHaveAttribute( 'rel', /noopener/ );
		await page.waitForLoadState( 'networkidle' );
		const html = await page.evaluate( () => document.body.innerHTML );
		expect( html ).not.toMatch( /21[p]ress|sig[m]a|delta[ ]assistant/i );
	} );
}
