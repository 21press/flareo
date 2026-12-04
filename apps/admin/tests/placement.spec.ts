// Stage 1 A7: placement rules (rest-v1 §2 `placement`) in Settings → Chat box → Where it shows: every page or some
// post types, and page IDs to hide on. Built admin.js against dev/mock-api.ts.
import { expect, test, type Page } from '@playwright/test';

/** The save bar is sticky at the bottom: bring it into view first (Chromium on a phone otherwise hits the content under it). */
const save = async ( p: Page ) => {
	const b = p.getByRole( 'button', { name: 'Save changes' } );
	await b.scrollIntoViewIfNeeded();
	await b.click();
};

const open = async ( p: Page ) => {
	await p.goto( '/?screen=settings' );
	await expect( p.getByRole( 'radiogroup', { name: 'Floating button' } ) ).toBeVisible();
};
const lastSave = async ( p: Page ) => ( await p.evaluate( () => ( window as any ).__kbCalls as { method: string; path: string; data?: any }[] ) ).filter( ( c ) => c.method === 'POST' && c.path.endsWith( '/admin/settings' ) ).pop()?.data;

test( 'every page by default; some types: pick Docs and Pages, saved as placement @mobile', async ( { page } ) => {
	await open( page );
	await expect( page.getByRole( 'radio', { name: 'On every page' } ) ).toBeChecked();
	await expect( page.getByRole( 'group', { name: 'Show it on:' } ) ).toHaveCount( 0 );
	await page.getByRole( 'radio', { name: 'Only on some types of content' } ).check();
	await expect( page.getByText( 'No type chosen: the floating button shows nowhere.' ) ).toBeVisible();
	const types = page.getByRole( 'group', { name: 'Show it on:' } );
	await types.getByRole( 'checkbox', { name: /Docs/ } ).check();
	await types.getByRole( 'checkbox', { name: /Pages/ } ).check();
	await expect( page.getByText( 'No type chosen' ) ).toHaveCount( 0 );
	await save( page );
	expect( ( await lastSave( page ) ).placement ).toEqual( { where: 'post_types', exclude_ids: [], post_types: [ 'doc', 'page' ] } );
} );

test( 'hide on page IDs: clean list saved, non-IDs flagged', async ( { page } ) => {
	await open( page );
	const ids = page.getByLabel( 'Hide on these pages' );
	await ids.fill( '12, 40 40;7 abc -3' );
	await expect( ids ).toHaveAttribute( 'aria-invalid', 'true' );
	await expect( ids ).toHaveAccessibleDescription( /Not an ID, left out: abc, -3/ );
	await ids.fill( '12, 40 40;7' );
	await expect( ids ).not.toHaveAttribute( 'aria-invalid', 'true' );
	await expect( page.getByText( 'Hidden on 3 pages.' ) ).toBeVisible();
	await save( page );
	expect( ( await lastSave( page ) ).placement ).toEqual( { where: 'all', exclude_ids: [ 12, 40, 7 ], post_types: [] } );
} );
