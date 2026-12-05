/**
 * A7: where the floating chat button shows (rest-v1 §2 `placement`, W8): every page, or only some post types, minus
 * the pages listed by ID. The rules are for the popup only: a chat block or the [p21_flareo_chat] shortcode always
 * shows where it is placed, and a page with one gets no floating button (one chat per page).
 */
import { useEffect, useState } from 'react';
import { __, _n, sprintf } from '@wordpress/i18n';
import type { Placement, Settings, SettingsResponse } from './types';
import { Check, Group, Row } from './ui';
import type { Draft } from './SettingsScreen';

type SetFn = < K extends keyof Draft >( key: K, value: Draft[ K ] ) => void;
const DEFAULT: Placement = { where: 'all', exclude_ids: [], post_types: [] };

/** "12, 40 and 7" → [12, 40, 7]: positive integers, once each, in order. Anything else is reported back. */
export function parseIds( text: string ): { ids: number[]; bad: string[] } {
	const ids: number[] = [];
	const bad: string[] = [];
	for ( const part of text.split( /[\s,;]+/ ) ) {
		if ( ! part ) continue;
		const n = Number( part );
		if ( Number.isInteger( n ) && n > 0 && n < 2 ** 53 ) {
			if ( ! ids.includes( n ) ) ids.push( n );
		} else bad.push( part );
	}
	return { ids, bad };
}

export function PlacementGroup( { data, s, set }: { data: SettingsResponse; s: Settings; set: SetFn } ) {
	const p: Placement = { ...DEFAULT, ...s.placement };
	const change = ( patch: Partial< Placement > ) => set( 'placement', { ...p, ...patch } );
	// The ID box keeps what the admin typed; the setting gets the clean list.
	const [ idsText, setIdsText ] = useState( p.exclude_ids.join( ', ' ) );
	const [ bad, setBad ] = useState< string[] >( [] );
	useEffect( () => {
		if ( parseIds( idsText ).ids.join() !== p.exclude_ids.join() ) setIdsText( p.exclude_ids.join( ', ' ) );
	}, [ p.exclude_ids.join() ] );
	const types = data.post_types;
	const noneChosen = p.where === 'post_types' && p.post_types.length === 0;
	return (
		<Group title={ __( 'Where it shows', 'flareo' ) }>
			<Row label={ __( 'Floating button', 'flareo' ) } hint={ __( 'A chat block or the [p21_flareo_chat] shortcode always shows where you put it, and that page gets no floating button.', 'flareo' ) }>
				<div className="stack stack--tight" role="radiogroup" aria-label={ __( 'Floating button', 'flareo' ) }>
					<label className="radio">
						<input className="radio__input" type="radio" name="flareo-where" checked={ p.where === 'all' } onChange={ () => change( { where: 'all' } ) } />
						{ __( 'On every page', 'flareo' ) }
					</label>
					<label className="radio">
						<input className="radio__input" type="radio" name="flareo-where" checked={ p.where === 'post_types' } onChange={ () => change( { where: 'post_types' } ) } />
						{ __( 'Only on some types of content', 'flareo' ) }
					</label>
				</div>
				{ p.where === 'post_types' && (
					<fieldset className="placement__types stack stack--tight">
						<legend className="setting__note">{ __( 'Show it on:', 'flareo' ) }</legend>
						{ types.map( ( t ) => (
							<Check key={ t.name } label={ t.label } hint={ t.name } checked={ p.post_types.includes( t.name ) } onChange={ ( on ) => change( { post_types: on ? [ ...p.post_types, t.name ] : p.post_types.filter( ( x ) => x !== t.name ) } ) } />
						) ) }
						{ noneChosen && (
							<p className="field__message field__message--warning" role="status">
								{ __( 'No type chosen: the floating button shows nowhere.', 'flareo' ) }
							</p>
						) }
					</fieldset>
				) }
			</Row>
			<Row label={ __( 'Hide on these pages', 'flareo' ) } htmlFor="flareo-exclude" hint={ __( 'Post or page IDs, separated by commas. You find the ID in the address when you edit a page (post=123).', 'flareo' ) }>
				<input
					id="flareo-exclude"
					className="field__input field__input--wide"
					type="text"
					inputMode="numeric"
					spellCheck={ false }
					placeholder="12, 40"
					value={ idsText }
					aria-invalid={ bad.length > 0 || undefined }
					aria-describedby={ bad.length ? 'flareo-exclude-error' : undefined }
					onChange={ ( e ) => {
						setIdsText( e.target.value );
						const r = parseIds( e.target.value );
						setBad( r.bad );
						if ( r.ids.join() !== p.exclude_ids.join() ) change( { exclude_ids: r.ids } );
					} }
				/>
				{ bad.length > 0 ? (
					<p className="field__message field__message--error" id="flareo-exclude-error">
						{ /* translators: %s: the parts that are not IDs. */ sprintf( __( 'Not an ID, left out: %s', 'flareo' ), bad.join( ', ' ) ) }
					</p>
				) : p.exclude_ids.length > 0 ? (
					<p className="setting__note">{ /* translators: %s: number of pages. */ sprintf( _n( 'Hidden on %s page.', 'Hidden on %s pages.', p.exclude_ids.length, 'flareo' ), String( p.exclude_ids.length ) ) }</p>
				) : null }
			</Row>
		</Group>
	);
}
