/**
 * A7: the knowledge index (rest-v1 §3.1–3.2). Which search the agent uses (whole site, hybrid or keyword) and why,
 * the embedding progress while a rebuild runs (polled every 3 s, only while it runs), and "Rebuild now". Shown on the
 * Knowledge screen, with a short version in Settings → AI agent → Knowledge. The search settings (`retrieval`,
 * `embed_provider`) are in Settings, next to it.
 */
import { useEffect, useRef, useState } from 'react';
import { __, _n, sprintf } from '@wordpress/i18n';
import { errorText, get, post } from './api';
import type { IndexStatus, Settings } from './types';
import { Notice, Row } from './ui';
import type { Draft } from './SettingsScreen';

const POLL_MS = 3000;

export const MODE_LABEL: Record< IndexStatus[ 'mode' ], string > = {
	whole: __( 'Whole site', 'flareo' ),
	hybrid: __( 'Hybrid search', 'flareo' ),
	keyword: __( 'Keyword search', 'flareo' ),
	empty: __( 'Nothing indexed', 'flareo' ),
};

const PROVIDER_NAME: Record< string, string > = { anthropic: 'Anthropic', openai: 'OpenAI', google: 'Google', compatible: __( 'The OpenAI-compatible service', 'flareo' ), mock: __( 'The test provider', 'flareo' ) };

/** Why the server chose this mode, in one sentence an owner can act on. */
export function reasonText( ix: IndexStatus, provider = '' ): string {
	switch ( ix.reason ) {
		case 'fits_context':
			/* translators: 1: tokens of content, 2: tokens allowed. */
			return sprintf( __( 'All your content fits in one prompt (%1$s of %2$s tokens), so every question gets the whole site.', 'flareo' ), ix.whole_corpus_tokens.toLocaleString(), ix.context_budget.toLocaleString() );
		case 'embeddings_ready':
			/* translators: %s: embedding model id. */
			return sprintf( __( 'Your content is too large for one prompt, so each question gets the best-matching sections: word matches plus meaning (embeddings, %s).', 'flareo' ), ix.embed_model || '—' );
		case 'no_embed_provider':
			/* translators: %s: provider name, such as Anthropic. */
			return sprintf( __( '%s has no embeddings API, so search is keyword-only. Pick an embeddings provider below for matches by meaning.', 'flareo' ), PROVIDER_NAME[ provider ] ?? __( 'The chat provider', 'flareo' ) );
		case 'embedding_in_progress':
			return __( 'Embeddings are being built. Until they are ready, search is keyword-only.', 'flareo' );
		case 'forced_keyword':
			return __( 'Keyword search, as chosen under Search below.', 'flareo' );
		case 'forced_whole':
			return __( 'The whole site goes into every prompt, as chosen under Search below. Large sites cost more per question.', 'flareo' );
		case 'no_sources':
			return __( 'Nothing to answer from yet. Add knowledge entries, or pick post types under Answer from.', 'flareo' );
		default:
			return '';
	}
}

const running = ( ix: IndexStatus | null ) => !! ix && ( ix.queue?.running || ix.reason === 'embedding_in_progress' && ix.embedded < ix.chunks && ! ix.embed_error );

/** The status, kept fresh while a rebuild or embedding runs. */
export function useIndexStatus( initial?: IndexStatus | null ) {
	const [ ix, setIx ] = useState< IndexStatus | null >( initial ?? null );
	const [ error, setError ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const timer = useRef< number >();
	const load = () =>
		get< IndexStatus >( '/admin/index/status' ).then(
			( r ) => {
				setIx( r );
				setError( '' );
			},
			( e ) => setError( errorText( e ) )
		);
	useEffect( () => {
		if ( ! initial ) void load();
	}, [] );
	useEffect( () => {
		window.clearTimeout( timer.current );
		if ( running( ix ) ) timer.current = window.setTimeout( load, POLL_MS );
		return () => window.clearTimeout( timer.current );
	}, [ ix ] );
	const rebuild = async () => {
		setBusy( true );
		setError( '' );
		try {
			setIx( await post< IndexStatus >( '/admin/index/rebuild' ) );
		} catch ( e ) {
			setError( errorText( e ) );
		} finally {
			setBusy( false );
		}
	};
	return { ix, error, busy, rebuild, reload: load };
}

/** Mode badge, why, progress, facts and Rebuild. compact: the one-row version for Settings. */
export function IndexPanel( { initial, provider, compact }: { initial?: IndexStatus | null; provider: string; compact?: boolean } ) {
	const { ix, error, busy, rebuild } = useIndexStatus( initial );
	if ( ! ix ) {
		return error ? <Notice kind="danger">{ error }</Notice> : <p className="setting__note">{ __( 'Loading the index status…', 'flareo' ) }</p>;
	}
	const live = running( ix );
	const pct = ix.chunks ? Math.round( ( ix.embedded / ix.chunks ) * 100 ) : 0;
	const showProgress = live || ( ix.reason === 'embedding_in_progress' && ix.chunks > 0 );
	return (
		<div className="index-status stack stack--tight" data-mode={ ix.mode }>
			<div className="setting__inline">
				<span className={ `badge${ ix.mode === 'empty' ? ' badge--danger' : ix.mode === 'keyword' ? '' : ' badge--success' }` }>{ MODE_LABEL[ ix.mode ] ?? ix.mode }</span>
				{ live && <span className="badge badge--accent">{ __( 'Rebuilding', 'flareo' ) }</span> }
				{ ix.docs !== undefined && <span className="setting__note">{ /* translators: %s: number of pages. */ sprintf( _n( '%s page', '%s pages', ix.docs, 'flareo' ), ix.docs.toLocaleString() ) }</span> }
				<span className="setting__note">{ /* translators: %s: number of knowledge entries. */ sprintf( _n( '%s knowledge entry', '%s knowledge entries', ix.sources?.knowledge_entries ?? 0, 'flareo' ), ( ix.sources?.knowledge_entries ?? 0 ).toLocaleString() ) }</span>
			</div>
			<p className="index-status__why">{ reasonText( ix, provider ) }</p>
			{ showProgress && (
				<div className={ `progress${ ix.embed_error ? ' progress--danger' : '' }` }>
					<div className="progress__head">
						<span className="progress__label" id="flareo-embed-progress">
							{ __( 'Embedding sections', 'flareo' ) }
						</span>
						<span className="progress__value">{ /* translators: 1: sections done, 2: all sections. */ sprintf( __( '%1$s of %2$s', 'flareo' ), ix.embedded.toLocaleString(), ix.chunks.toLocaleString() ) }</span>
					</div>
					<div className="progress__track" role="progressbar" aria-labelledby="flareo-embed-progress" aria-valuemin={ 0 } aria-valuemax={ ix.chunks } aria-valuenow={ ix.embedded } aria-valuetext={ /* translators: %s: percent. */ sprintf( __( '%s%%', 'flareo' ), String( pct ) ) }>
						<div className="progress__bar" style={ { [ '--fill' as string ]: `${ pct }%` } } />
					</div>
					{ live && typeof ix.queue?.rebuilt === 'number' && <p className="setting__note">{ /* translators: %s: number of pages. */ sprintf( _n( '%s page re-indexed so far.', '%s pages re-indexed so far.', ix.queue.rebuilt, 'flareo' ), ix.queue.rebuilt.toLocaleString() ) }</p> }
				</div>
			) }
			{ ix.embed_error && <Notice kind="warning">{ /* translators: %s: error message from the embeddings provider. */ sprintf( __( 'Embedding stopped: %s Search stays keyword-only until a rebuild finishes.', 'flareo' ), ix.embed_error ) }</Notice> }
			{ ix.fulltext === false && ! compact && <p className="setting__note">{ __( 'This database has no FULLTEXT search, so Flareo ranks words itself. It works the same, a little slower on large sites.', 'flareo' ) }</p> }
			{ ! compact && (
				<dl className="facts">
					<div className="facts__item">
						<dt>{ __( 'Sections', 'flareo' ) }</dt>
						<dd>{ ix.chunks.toLocaleString() }</dd>
					</div>
					<div className="facts__item">
						<dt>{ __( 'Embeddings', 'flareo' ) }</dt>
						<dd>{ ix.embed_model ? /* translators: 1: model id, 2: dimensions. */ sprintf( __( '%1$s, %2$s dimensions', 'flareo' ), ix.embed_model, String( ix.dims ) ) : __( 'None', 'flareo' ) }</dd>
					</div>
					<div className="facts__item">
						<dt>{ __( 'Whole site', 'flareo' ) }</dt>
						<dd>{ /* translators: 1: tokens, 2: tokens allowed. */ sprintf( __( '%1$s of %2$s tokens', 'flareo' ), ix.whole_corpus_tokens.toLocaleString(), ix.context_budget.toLocaleString() ) }</dd>
					</div>
					<div className="facts__item">
						<dt>{ __( 'Last built', 'flareo' ) }</dt>
						<dd>{ ix.last_built ? formatTime( ix.last_built ) : __( 'Not yet', 'flareo' ) }</dd>
					</div>
				</dl>
			) }
			<div className="setting__inline">
				<button type="button" className="button" disabled={ busy || live } onClick={ rebuild }>
					{ busy ? __( 'Starting…', 'flareo' ) : __( 'Rebuild now', 'flareo' ) }
				</button>
				<span className="setting__note">{ live ? __( 'Runs in the background. You can leave this page.', 'flareo' ) : __( 'It also updates by itself when you publish or edit content.', 'flareo' ) }</span>
			</div>
			{ error && <Notice kind="danger">{ error }</Notice> }
		</div>
	);
}

/** ISO time in the admin's locale, without seconds. */
function formatTime( iso: string ): string {
	const d = new Date( iso );
	return Number.isNaN( d.getTime() ) ? iso : d.toLocaleString( undefined, { dateStyle: 'medium', timeStyle: 'short' } );
}

type SetFn = < K extends keyof Draft >( key: K, value: Draft[ K ] ) => void;

/** Search (retrieval) and Embeddings (embed_provider), saved with the other settings. */
export function SearchRows( { s, set }: { s: Settings; set: SetFn } ) {
	return (
		<>
			<Row label={ __( 'Search', 'flareo' ) } htmlFor="flareo-retrieval" hint={ __( 'Automatic sends the whole site when it fits in one prompt, else the best-matching sections.', 'flareo' ) }>
				<select id="flareo-retrieval" className="field__select" value={ s.retrieval ?? 'auto' } onChange={ ( e ) => set( 'retrieval', e.target.value as Settings[ 'retrieval' ] ) }>
					<option value="auto">{ __( 'Automatic (recommended)', 'flareo' ) }</option>
					<option value="keyword">{ __( 'Keyword search only', 'flareo' ) }</option>
					<option value="whole">{ __( 'Always the whole site', 'flareo' ) }</option>
				</select>
			</Row>
			<Row label={ __( 'Embeddings', 'flareo' ) } htmlFor="flareo-embed" hint={ __( 'Matches questions by meaning, not just words. Your content is sent to this provider to build the index. "None" sends nothing for search.', 'flareo' ) }>
				<select id="flareo-embed" className="field__select" value={ s.embed_provider ?? '' } onChange={ ( e ) => set( 'embed_provider', e.target.value as Settings[ 'embed_provider' ] ) }>
					<option value="">{ __( 'Same as the chat provider, when it can', 'flareo' ) }</option>
					<option value="openai">OpenAI</option>
					<option value="google">Google</option>
					<option value="compatible">{ __( 'OpenAI-compatible', 'flareo' ) }</option>
					<option value="none">{ __( 'None (keyword search)', 'flareo' ) }</option>
				</select>
			</Row>
		</>
	);
}
