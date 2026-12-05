// §9a row 10 (ARCH): "Powered by Flareo AI" is off by default; the admin turns it on in Settings → Data and privacy.
// The live preview follows the unsaved toggle, and Save sends powered_by.
import { expect, test } from '@playwright/test';

test( 'Credit toggle: off by default, the preview follows it, and it saves @mobile', async ( { page } ) => {
	await page.goto( '/?screen=settings' );
	const toggle = page.getByRole( 'checkbox', { name: /Show "Powered by Flareo AI"/ } );
	await expect( toggle ).not.toBeChecked();
	// On phones the live preview is behind its own button; the preview checks run on the desktop projects.
	const preview = ! test.info().project.name.startsWith( 'mobile' );
	const host = page.locator( 'flareo-chat' );
	if ( preview ) {
		await expect( host.locator( '#flareo-panel' ) ).toBeVisible();
		await expect( host.locator( '.flareo-powered' ) ).toHaveCount( 0 );
	}

	await page.locator( 'label.toggle', { has: toggle } ).locator( '.toggle__track' ).click();
	await expect( toggle ).toBeChecked();
	if ( preview ) {
		const link = host.locator( '.flareo-powered' ).filter( { visible: true } ).first();
		await expect( link ).toHaveAttribute( 'href', 'https://wordpress.org/plugins/flareo/' );
		await expect( link ).toHaveAttribute( 'rel', 'noopener noreferrer nofollow' );
	}

	const b = page.getByRole( 'button', { name: 'Save changes' } );
	await b.scrollIntoViewIfNeeded();
	await b.click();
	await expect.poll( async () => ( await page.evaluate( () => ( window as any ).__kbCalls as { method: string; path: string; data?: any }[] ) ).filter( ( c ) => c.method === 'POST' && c.path.endsWith( '/admin/settings' ) ).pop()?.data?.powered_by ).toBe( true );
} );
