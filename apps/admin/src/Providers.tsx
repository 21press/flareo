/**
 * A7, Settings → AI agent → Connection (rest-v1 §2, §3.4): the provider (Anthropic, OpenAI, Google, or an
 * OpenAI-compatible profile with presets), its model, its key and where the key comes from (Flareo settings,
 * wp-config.php or WordPress Connectors), plus "Test connection" and "Refresh models". Both buttons are admin
 * clicks only (§9a row 7): nothing here calls a provider by itself.
 */
import { useEffect, useState, type ReactElement } from 'react';
import { __, sprintf } from '@wordpress/i18n';
import { errorText, get, post } from './api';
import type { CompatibleProfile, KeyStatus, ProviderId, ProviderInfo, ProviderModel, ProviderTest, Settings, SettingsResponse } from './types';
import { Notice, Row, Spinner } from './ui';
import type { Draft } from './SettingsScreen';

type SetFn = < K extends keyof Draft >( key: K, value: Draft[ K ] ) => void;

const LABELS: Record< ProviderId, string > = {
	anthropic: __( 'Anthropic (Claude)', 'flareo' ),
	openai: __( 'OpenAI', 'flareo' ),
	google: __( 'Google (Gemini)', 'flareo' ),
	compatible: __( 'OpenAI-compatible', 'flareo' ),
};
const CONSTANTS: Record< ProviderId, string > = {
	anthropic: 'P21_FLAREO_ANTHROPIC_KEY',
	openai: 'P21_FLAREO_OPENAI_KEY',
	google: 'P21_FLAREO_GOOGLE_KEY',
	compatible: 'P21_FLAREO_COMPATIBLE_KEY',
};
const EMPTY_PROFILE: CompatibleProfile = { preset: '', base_url: '', model: '', embed_model: '', api_version: '', deployment: '' };

/** The provider list (presets, live models, readiness). Loaded once per screen; reloaded after a save. */
export function useProviders( saved: SettingsResponse ) {
	const [ list, setList ] = useState< ProviderInfo[] | null >( null );
	const [ error, setError ] = useState( '' );
	useEffect( () => {
		get< { providers: ProviderInfo[] } >( '/admin/providers' )
			.then( ( r ) => setList( Array.isArray( r?.providers ) ? r.providers : [] ) )
			.catch( ( e ) => setError( errorText( e ) ) );
	}, [ saved ] );
	return { list, error };
}

export function ConnectionRows( { data, s, set, draft, dirty, streamTest }: { data: SettingsResponse; s: Settings; set: SetFn; draft: Draft; dirty: boolean; streamTest: ReactElement } ) {
	const { list, error } = useProviders( data );
	const provider = s.provider;
	const info = list?.find( ( p ) => p.id === provider );
	return (
		<>
			<Row label={ __( 'Provider', 'flareo' ) } htmlFor="flareo-provider">
				<select id="flareo-provider" className="field__select field__input--wide" value={ provider } onChange={ ( e ) => set( 'provider', e.target.value as Settings[ 'provider' ] ) }>
					{ ( Object.keys( LABELS ) as ProviderId[] ).map( ( id ) => (
						<option key={ id } value={ id }>
							{ LABELS[ id ] }
						</option>
					) ) }
					{ data.settings.mock_allowed && <option value="mock">{ __( 'Test provider (no AI, local sites only)', 'flareo' ) }</option> }
				</select>
			</Row>
			{ error && <Notice kind="warning">{ /* translators: %s: error message. */ sprintf( __( 'The provider list did not load: %s', 'flareo' ), error ) }</Notice> }
			{ provider === 'compatible' && <CompatibleRows info={ info } s={ s } set={ set } /> }
			{ provider !== 'mock' && provider !== 'compatible' && <ModelSelect provider={ provider } info={ info } s={ s } set={ set } /> }
			{ provider !== 'mock' && <KeyRow provider={ provider } status={ keyOf( data.settings, provider ) } draft={ draft } set={ set } needsKey={ provider !== 'compatible' || presetOf( info, s.compatible?.preset )?.needs_key !== false } hostChange={ hostOf( s.compatible?.base_url ) !== hostOf( data.settings.compatible?.base_url ) } /> }
			{ provider !== 'mock' && <TestRow provider={ provider } dirty={ dirty } info={ info } /> }
			<Row label={ __( 'Streaming', 'flareo' ) } hint={ __( 'Shows whether answers can appear word by word on this server.', 'flareo' ) }>
				{ streamTest }
			</Row>
		</>
	);
}

const keyOf = ( st: Settings, p: ProviderId ): KeyStatus => ( st[ `${ p }_key` as 'anthropic_key' ] as KeyStatus | undefined ) ?? { set: false, source: 'none', last4: '' };
/** A base URL's host, lowercased ('' when it has none), like Settings::host() on the server. */
const hostOf = ( url = '' ) => {
	try {
		return new URL( url.trim() ).hostname.toLowerCase();
	} catch {
		return '';
	}
};
const presetOf = ( info: ProviderInfo | undefined, id = '' ) => info?.presets?.find( ( x ) => x.id === id );

/** Model: the registry's list for the provider, with prices; a stored model not in the list stays selectable. */
function ModelSelect( { provider, info, s, set }: { provider: Exclude< ProviderId, 'compatible' >; info?: ProviderInfo; s: Settings; set: SetFn } ) {
	const field = `${ provider }_model` as 'anthropic_model' | 'openai_model' | 'google_model';
	const fromSettings = s.models?.[ provider ] ?? [];
	const models: { id: string; label: string; note: string }[] = info?.models?.length
		? info.models.map( ( m ) => ( { id: m.id, label: m.label, note: priceNote( m ) } ) )
		: fromSettings.map( ( m ) => ( { id: m.id, label: m.label, note: '' } ) );
	const fallback = fromSettings.find( ( m ) => m.default )?.id ?? models[ 0 ]?.id ?? '';
	const value = ( s[ field ] as string | undefined ) || fallback;
	const listed = models.some( ( m ) => m.id === value );
	return (
		<Row label={ __( 'Model', 'flareo' ) } htmlFor="flareo-model" hint={ __( 'Faster models answer sooner and cost less; the most capable ones are slower and cost more. Prices are per million tokens, in and out.', 'flareo' ) }>
			<select id="flareo-model" className="field__select field__input--wide" value={ value } onChange={ ( e ) => set( field, e.target.value ) }>
				{ models.map( ( m ) => (
					<option key={ m.id } value={ m.id }>
						{ m.note ? /* translators: 1: model name, 2: model id, 3: price. */ sprintf( __( '%1$s (%2$s) · %3$s', 'flareo' ), m.label, m.id, m.note ) : /* translators: 1: model name, 2: model id. */ sprintf( __( '%1$s (%2$s)', 'flareo' ), m.label, m.id ) }
					</option>
				) ) }
				{ ! listed && value ? <option value={ value }>{ /* translators: %s: model id. */ sprintf( __( '%s (current, not in the list)', 'flareo' ), value ) }</option> : null }
			</select>
		</Row>
	);
}

/** "$1 / $5": the price per million tokens in and out, or "price unknown". */
export function priceNote( m: Pick< ProviderModel, 'price' | 'price_source' > ): string {
	if ( ! m.price ) return __( 'price unknown', 'flareo' );
	/* translators: 1: USD per million input tokens, 2: USD per million output tokens. */
	return sprintf( __( '$%1$s / $%2$s', 'flareo' ), String( m.price.in ), String( m.price.out ) );
}

/** The OpenAI-compatible profile: preset, base URL, model (typed, or picked from a refreshed list); Azure: deployment and api-version. */
function CompatibleRows( { info, s, set }: { info?: ProviderInfo; s: Settings; set: SetFn } ) {
	const c = { ...EMPTY_PROFILE, ...s.compatible };
	const change = ( patch: Partial< CompatibleProfile > ) => set( 'compatible', { ...c, ...patch } );
	const presets = info?.presets ?? [];
	const preset = presetOf( info, c.preset );
	const azure = c.preset === 'azure';
	const [ refresh, setRefresh ] = useState< { busy: boolean; error: string; models: ProviderModel[] } >( { busy: false, error: '', models: info?.models ?? [] } );
	useEffect( () => setRefresh( ( r ) => ( { ...r, models: info?.models ?? r.models } ) ), [ info ] );
	const fetchModels = async () => {
		setRefresh( { busy: true, error: '', models: refresh.models } );
		try {
			const r = await post< { models: ProviderModel[] } >( '/admin/providers/compatible/models/refresh' );
			setRefresh( { busy: false, error: '', models: Array.isArray( r?.models ) ? r.models : [] } );
		} catch ( e ) {
			setRefresh( { busy: false, error: errorText( e ), models: refresh.models } );
		}
	};
	return (
		<>
			<Row label={ __( 'Service', 'flareo' ) } htmlFor="flareo-preset" hint={ __( 'Any service with an OpenAI-style chat API. A preset fills in its address.', 'flareo' ) }>
				<select
					id="flareo-preset"
					className="field__select field__input--wide"
					value={ c.preset }
					onChange={ ( e ) => {
						const p = presets.find( ( x ) => x.id === e.target.value );
						change( { preset: e.target.value, base_url: p ? p.base_url : c.base_url } );
					} }
				>
					<option value="">{ __( 'Choose a service…', 'flareo' ) }</option>
					{ presets.map( ( p ) => (
						<option key={ p.id } value={ p.id }>
							{ p.label }
						</option>
					) ) }
				</select>
			</Row>
			<Row label={ __( 'Base URL', 'flareo' ) } htmlFor="flareo-base-url" hint={ azure ? __( 'Your Azure resource, for example https://NAME.openai.azure.com', 'flareo' ) : __( 'https only; http only for a server on this machine (Ollama, LM Studio).', 'flareo' ) }>
				<input id="flareo-base-url" className="field__input field__input--wide" type="url" inputMode="url" spellCheck={ false } placeholder="https://" value={ c.base_url } onChange={ ( e ) => change( { base_url: e.target.value.trim() } ) } />
			</Row>
			{ azure ? (
				<>
					<Row label={ __( 'Deployment', 'flareo' ) } htmlFor="flareo-deployment" hint={ __( 'The deployment name in Azure AI Foundry. Azure lists no models, so type it.', 'flareo' ) }>
						<input id="flareo-deployment" className="field__input" type="text" spellCheck={ false } value={ c.deployment ?? '' } onChange={ ( e ) => change( { deployment: e.target.value.trim() } ) } />
					</Row>
					<Row label={ __( 'API version', 'flareo' ) } htmlFor="flareo-api-version">
						<input id="flareo-api-version" className="field__input" type="text" spellCheck={ false } placeholder="2024-10-21" value={ c.api_version ?? '' } onChange={ ( e ) => change( { api_version: e.target.value.trim() } ) } />
					</Row>
				</>
			) : (
				<Row label={ __( 'Model', 'flareo' ) } htmlFor="flareo-compatible-model" hint={ __( 'Type the model name, or load the service\'s list.', 'flareo' ) }>
					<div className="setting__inline">
						<input id="flareo-compatible-model" className="field__input field__input--wide" type="text" spellCheck={ false } list="flareo-compatible-models" value={ c.model } onChange={ ( e ) => change( { model: e.target.value.trim() } ) } />
						<datalist id="flareo-compatible-models">
							{ refresh.models.map( ( m ) => (
								<option key={ m.id } value={ m.id }>
									{ priceNote( m ) }
								</option>
							) ) }
						</datalist>
						<button type="button" className="button" disabled={ refresh.busy || ! c.base_url } onClick={ fetchModels }>
							{ refresh.busy ? __( 'Loading…', 'flareo' ) : __( 'Load models', 'flareo' ) }
						</button>
					</div>
					{ refresh.error && <Notice kind="warning">{ refresh.error }</Notice> }
					{ ! refresh.error && refresh.models.length > 0 && (
						<p className="setting__note" role="status">
							{ /* translators: %s: number of models. */ sprintf( __( '%s models loaded. Start typing to pick one.', 'flareo' ), String( refresh.models.length ) ) }
						</p>
					) }
				</Row>
			) }
			{ /* Custom is keyless in models.json (it may be local), but it can be any host: no "your own server" claim. */ }
			{ preset && ! preset.needs_key && 'custom' !== preset.id && <Notice kind="info">{ __( 'This service runs on your own server and needs no key.', 'flareo' ) }</Notice> }
		</>
	);
}

/** The key, by where it comes from (rest-v1 §2 "Key state"; precedence: wp-config.php, then Flareo, then Connectors). */
function KeyRow( { provider, status, draft, set, needsKey, hostChange = false }: { provider: ProviderId; status: KeyStatus; draft: Draft; set: SetFn; needsKey: boolean; hostChange?: boolean } ) {
	const field = `${ provider }_key` as 'anthropic_key';
	const typed = ( draft[ field ] as string | undefined ) ?? '';
	if ( status.source === 'constant' ) {
		return (
			<Row label={ __( 'API key', 'flareo' ) }>
				<p className="setting__note">
					<span className="badge badge--success">{ __( 'wp-config.php', 'flareo' ) }</span> { /* translators: 1: constant name, 2: the key's last 4 characters. */ sprintf( __( 'Set by %1$s (…%2$s). It wins over any other key.', 'flareo' ), CONSTANTS[ provider ], status.last4 ) }
				</p>
				{ provider === 'compatible' && <HostPin status={ status } /> }
			</Row>
		);
	}
	return (
		<Row
			label={ __( 'API key', 'flareo' ) }
			htmlFor="flareo-key"
			hint={ status.source === 'connectors' ? __( 'Optional. A key pasted here is used instead of the one from Connectors. Stored encrypted, never shown again.', 'flareo' ) : needsKey ? __( 'Stored encrypted. It is never shown again or sent to the browser.', 'flareo' ) : __( 'Optional for this service.', 'flareo' ) }
		>
			{ status.source === 'connectors' && (
				<p className="setting__note" data-key-source="connectors">
					<span className="badge badge--success">{ __( 'Connectors', 'flareo' ) }</span> { /* translators: %s: the key's last 4 characters. */ sprintf( __( 'Using the key from WordPress Connectors (…%s). Flareo does not store it.', 'flareo' ), status.last4 ) }
				</p>
			) }
			{ status.source === 'unreadable' && <Notice kind="warning">{ __( 'The saved key can\'t be read (the site\'s security keys changed). Paste it again.', 'flareo' ) }</Notice> }
			<div className="setting__inline">
				<input
					id="flareo-key"
					className="field__input field__input--wide"
					type="password"
					autoComplete="off"
					placeholder={ status.source === 'settings' && status.set ? /* translators: %s: the key's last 4 characters. */ sprintf( __( 'Saved (…%s). Type to replace.', 'flareo' ), status.last4 ) : status.source === 'connectors' ? __( 'Paste a key to use instead', 'flareo' ) : __( 'Paste the key', 'flareo' ) }
					value={ typed }
					onChange={ ( e ) => set( field, e.target.value ) }
				/>
				{ status.source === 'settings' && status.set && (
					<button type="button" className="button button--link" onClick={ () => set( field, '' ) }>
						{ __( 'Remove saved key', 'flareo' ) }
					</button>
				) }
			</div>
			{ provider === 'compatible' && hostChange && status.source === 'settings' && status.set && ! typed && (
				<Notice kind="warning">{ __( 'Saving the new base URL removes the saved key, so it is never sent to a different service. Paste the key for the new address.', 'flareo' ) }</Notice>
			) }
			<p className="setting__note">
				{ provider === 'compatible'
					? /* translators: 1: key constant, 2: host constant. */ sprintf( __( 'Or define %1$s in wp-config.php, and %2$s with the service\'s host name so the key only ever goes there.', 'flareo' ), CONSTANTS[ provider ], COMPATIBLE_HOST )
					: /* translators: %s: constant name. */ sprintf( __( 'Or define %s in wp-config.php.', 'flareo' ), CONSTANTS[ provider ] ) }
			</p>
		</Row>
	);
}

const COMPATIBLE_HOST = 'P21_FLAREO_COMPATIBLE_HOST';

/** D13 (audit M1): where the wp-config key for the compatible profile goes. Unpinned: a warning naming the host. */
function HostPin( { status }: { status: KeyStatus } ) {
	const host = status.host || __( 'no address yet', 'flareo' );
	if ( status.host_pinned ) {
		return <p className="setting__note">{ /* translators: 1: host name, 2: constant name. */ sprintf( __( 'Sent only to %1$s, as %2$s requires.', 'flareo' ), host, COMPATIBLE_HOST ) }</p>;
	}
	if ( status.host_pinned === false ) {
		return (
			<Notice kind="warning">
				{ /* translators: 1: host name, 2: constant name. */ sprintf( __( 'This key goes to %1$s, the base URL saved here, and would follow it if the address changed. Define %2$s in wp-config.php to lock the key to that host.', 'flareo' ), host, COMPATIBLE_HOST ) }
			</Notice>
		);
	}
	return null;
}

const TEST_CODES: Record< string, string > = {
	no_key: __( 'There is no API key for this provider yet.', 'flareo' ),
	not_configured: __( 'Fill in the base URL and the model (Azure: the deployment and API version) first.', 'flareo' ),
};

/** One tiny request (≤ 16 tokens) with the saved settings. Unsaved changes must be saved first. */
function TestRow( { provider, dirty, info }: { provider: ProviderId; dirty: boolean; info?: ProviderInfo } ) {
	const [ state, setState ] = useState< { busy: boolean; result: ProviderTest | null; error: string } >( { busy: false, result: null, error: '' } );
	useEffect( () => setState( { busy: false, result: null, error: '' } ), [ provider ] );
	const run = async () => {
		setState( { busy: true, result: null, error: '' } );
		try {
			setState( { busy: false, result: await post< ProviderTest >( `/admin/providers/${ provider }/test` ), error: '' } );
		} catch ( e ) {
			setState( { busy: false, result: null, error: errorText( e ) } );
		}
	};
	const r = state.result;
	return (
		<Row label={ __( 'Connection', 'flareo' ) } hint={ __( 'Sends one very short question with the saved settings. It costs a fraction of a cent.', 'flareo' ) }>
			<div className="setting__inline">
				<button type="button" className="button" disabled={ state.busy || dirty } onClick={ run }>
					{ state.busy ? __( 'Testing…', 'flareo' ) : __( 'Test connection', 'flareo' ) }
				</button>
				{ state.busy ? <Spinner /> : dirty ? <span className="setting__note">{ __( 'Save your changes first.', 'flareo' ) }</span> : null }
				{ provider === 'compatible' && info && ! info.ready && ! dirty && <span className="badge">{ __( 'Not set up yet', 'flareo' ) }</span> }
			</div>
			<div role="status">
				{ r && r.ok && <Notice kind="success">{ /* translators: %s: milliseconds. */ sprintf( __( 'Connected. The provider answered in %s ms.', 'flareo' ), String( r.latency_ms ) ) }</Notice> }
				{ r && ! r.ok && <Notice kind="danger">{ TEST_CODES[ r.code ] ?? ( /* translators: 1: error code, 2: message. */ sprintf( __( 'The provider refused: %1$s %2$s', 'flareo' ), r.code, r.message ) ) }</Notice> }
				{ state.error && <Notice kind="danger">{ state.error }</Notice> }
			</div>
		</Row>
	);
}
