/*
 * D5 (contract C1 §12): the stored answer keeps the server's [n] markers, and n is an internal ID (docs 1..N with
 * whole-mode gaps, knowledge entries from 901). The transcript shows them like the widget does: 1, 2, 3… in
 * first-use order. Only an n in meta.cited becomes a chip (the server already stripped the rest); [n] inside code
 * stays as written. Text nodes only, never innerHTML.
 */
import type { ReactNode } from 'react';
import { __, sprintf } from '@wordpress/i18n';

const MARK = /\[(\d{1,5}(?:\s*,\s*\d{1,5})*)\]/g;
/** Fenced blocks (to the closing fence or the end) and inline code: never touched. */
const CODE = /```[\s\S]*?(?:```|$)|`[^`\n]+`/g;

type Part = string | { n: number; label: number };

/** The body split into text and chips, with labels by first use. Without a `cited` list the body is plain text. */
export function citeParts( body: string, cited: unknown ): Part[] {
	const known = new Set( Array.isArray( cited ) ? cited.filter( ( n ): n is number => Number.isInteger( n ) ) : [] );
	if ( ! known.size ) {
		return [ body ];
	}
	const labels = new Map< number, number >();
	const out: Part[] = [];
	const prose = ( text: string ) => {
		let last = 0;
		for ( const m of text.matchAll( MARK ) ) {
			const ns = m[ 1 ].split( ',' ).map( ( x ) => parseInt( x.trim(), 10 ) );
			const hits = ns.filter( ( n, i ) => known.has( n ) && ns.indexOf( n ) === i );
			if ( ! hits.length ) {
				continue; // not a citation (e.g. "[2024]"): leave it as written
			}
			const at = m.index ?? 0;
			if ( at > last ) {
				out.push( text.slice( last, at ) );
			}
			for ( const n of hits ) {
				if ( ! labels.has( n ) ) {
					labels.set( n, labels.size + 1 );
				}
				out.push( { n, label: labels.get( n )! } );
			}
			last = at + m[ 0 ].length;
		}
		if ( last < text.length ) {
			out.push( text.slice( last ) );
		}
	};
	let last = 0;
	for ( const m of body.matchAll( CODE ) ) {
		const at = m.index ?? 0;
		prose( body.slice( last, at ) );
		out.push( m[ 0 ] );
		last = at + m[ 0 ].length;
	}
	prose( body.slice( last ) );
	return out;
}

/** The answer text with its citations as small numbered chips. */
export function CitedBody( { body, cited }: { body: string; cited: unknown } ) {
	const nodes: ReactNode[] = citeParts( body, cited ).map( ( p, i ) =>
		typeof p === 'string' ? (
			p
		) : (
			<span
				key={ i }
				className="chat__cite"
				// The server's ID stays available on hover, for matching against logs and evals.
				title={ /* translators: %d: the source's internal ID. */ sprintf( __( 'Source ID %d', 'flareo' ), p.n ) }
			>
				<span className="screen-reader-text">{ __( 'Source', 'flareo' ) } </span>
				{ p.label }
			</span>
		)
	);
	return <>{ nodes }</>;
}
