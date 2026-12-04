// A1: the theme picker (Clean / Bold) on Settings → Chat box, with the live preview following it at once.
import { expect, test, type Page } from '@playwright/test';

const host = ( p: Page ) => p.locator( '#flareo-preview-stage flareo-chat, body > flareo-chat' ).first();
const saveBtn = ( p: Page ) => p.getByRole( 'button', { name: 'Save changes' } );

test( 'Clean by default; picking Bold restyles the preview at once and saves "theme"', async ( { page } ) => {
	await page.goto( '/?screen=settings#chat-box' );
	const group = page.getByRole( 'radiogroup', { name: 'Theme' } );
	await expect( group ).toBeVisible();
	await expect( group.getByRole( 'radio', { name: /Clean/ } ) ).toBeChecked();
	await expect( host( page ) ).toHaveAttribute( 'data-theme', 'clean' );
	// Clean with "Follow the page": two colour columns, and the scheme can be picked.
	await expect( page.locator( '.colour-table thead th' ) ).toHaveCount( 3 );
	await expect( page.locator( '#flareo-scheme' ) ).toBeEnabled();

	await group.getByText( 'Bold', { exact: true } ).click();
	await expect( group.getByRole( 'radio', { name: /Bold/ } ) ).toBeChecked();
	await expect( host( page ) ).toHaveAttribute( 'data-theme', 'bold' );
	await expect( host( page ) ).toHaveAttribute( 'data-scheme', 'light' );
	// Bold has one look: one colour column, no scheme choice, and the theme's own ember as the brand default.
	await expect( page.locator( '.colour-table thead th' ) ).toHaveCount( 2 );
	await expect( page.locator( '#flareo-scheme' ) ).toBeDisabled();
	await expect( page.getByText( 'Bold has one look that reads on light and dark sites' ) ).toBeVisible();

	await saveBtn( page ).click();
	await expect( page.getByText( 'Changes saved.' ).first() ).toBeVisible();
	// The mock keeps what the server stored (settings it knows only): "theme" went through and came back.
	await expect( page.getByRole( 'radiogroup', { name: 'Theme' } ).getByRole( 'radio', { name: /Bold/ } ) ).toBeChecked();
	await expect( saveBtn( page ) ).toHaveCount( 0 ); // nothing left unsaved: the save bar is gone
} );

test( 'the theme picker works from the keyboard and shows a focus ring @mobile', async ( { page } ) => {
	await page.goto( '/?screen=settings#chat-box' );
	const clean = page.getByRole( 'radio', { name: /Clean/ } );
	await clean.focus();
	await page.keyboard.press( 'ArrowRight' );
	await expect( page.getByRole( 'radio', { name: /Bold/ } ) ).toBeChecked();
	// WebKit doesn't treat a scripted focus + arrow key as :focus-visible, so the ring is checked where the browser does.
	const visible = await page.getByRole( 'radio', { name: /Bold/ } ).evaluate( ( el ) => el.matches( ':focus-visible' ) );
	const outline = await page.locator( '.theme-picker__option.is-selected' ).evaluate( ( el ) => getComputedStyle( el ).outlineStyle );
	expect( outline ).toBe( visible ? 'solid' : 'none' );
	if ( test.info().project.name.includes( 'chrom' ) ) expect( visible ).toBe( true );
} );
