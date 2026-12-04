#!/usr/bin/env node
/**
 * Refresh the Cloudflare edge ranges bundled in includes/security/class-cloudflare.php (BUNDLED and
 * BUNDLED_AT). The plugin never downloads them (wp.org: no offloading); every release refreshes them here.
 *
 *   npm run cloudflare-ips            rewrite the PHP file when Cloudflare's lists changed
 *   npm run cloudflare-ips -- --check exit 1 when the bundled list differs from Cloudflare's (release and deploy run this)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { ROOT } from '../tests/bin/root.mjs';

const FILE = `${ ROOT }/includes/security/class-cloudflare.php`;
const LISTS = [ 'https://www.cloudflare.com/ips-v4', 'https://www.cloudflare.com/ips-v6' ];
const check = process.argv.includes( '--check' );

/** One list: CIDR lines only, at least one. */
function parse( body, url ) {
	const lines = body.split( /\r?\n/ ).map( ( l ) => l.trim() ).filter( Boolean );
	for ( const line of lines ) {
		const [ ip, bits, extra ] = line.split( '/' );
		if ( extra !== undefined || ! isIP( ip ) || ! /^\d+$/.test( bits ?? '' ) ) {
			throw new Error( `${ url }: not a CIDR range: ${ JSON.stringify( line ).slice( 0, 80 ) }` );
		}
	}
	if ( ! lines.length ) throw new Error( `${ url }: empty list` );
	return lines;
}

const live = [];
for ( const url of LISTS ) {
	const res = await fetch( url, { signal: AbortSignal.timeout( 15000 ) } );
	if ( ! res.ok ) throw new Error( `${ url }: HTTP ${ res.status }` );
	live.push( ...parse( await res.text(), url ) );
}

const php = readFileSync( FILE, 'utf8' );
const block = /(public const BUNDLED = array\(\n)([\s\S]*?)(\n\t\);)/;
const m = php.match( block );
if ( ! m ) throw new Error( 'BUNDLED not found in class-cloudflare.php' );
const bundled = [ ...m[ 2 ].matchAll( /'([^']+)'/g ) ].map( ( x ) => x[ 1 ] );
const same = bundled.length === live.length && bundled.every( ( r, i ) => r === live[ i ] );

if ( check ) {
	if ( same ) {
		console.log( `cloudflare-ips: the bundled ${ bundled.length } ranges match Cloudflare's lists.` );
		process.exit( 0 );
	}
	console.error( 'cloudflare-ips: the bundled ranges differ from Cloudflare\'s lists. Run npm run cloudflare-ips and commit.' );
	process.exit( 1 );
}
if ( same ) {
	console.log( `cloudflare-ips: no change (${ bundled.length } ranges).` );
	process.exit( 0 );
}
const today = new Date().toISOString().slice( 0, 10 );
const out = php
	.replace( block, `$1${ live.map( ( r ) => `\t\t'${ r }',` ).join( '\n' ) }$3` )
	.replace( /public const BUNDLED_AT = '\d{4}-\d{2}-\d{2}';/, `public const BUNDLED_AT = '${ today }';` );
writeFileSync( FILE, out );
console.log( `cloudflare-ips: ${ bundled.length } → ${ live.length } ranges, dated ${ today }. Commit includes/security/class-cloudflare.php.` );
