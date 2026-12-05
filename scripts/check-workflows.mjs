#!/usr/bin/env node
/**
 * CI guard for the release rules (PLAN §13): only plain X.Y.Z tags deploy to WordPress.org. Alphas, betas
 * and release candidates never do; they ship as CI build artifacts. Checks:
 * - deploy-to-wpdotorg.yml triggers on tags only, and its tag filter (read with GitHub's filter-pattern
 *   rules) matches 1.0.0 and rejects 1.0.0-alpha.1, -beta.1, -rc.1, v1.0.0 and the like;
 * - the deploy job re-checks the tag itself before anything reaches SVN;
 * - the readme/assets workflow runs only on main (main = what is live on WordPress.org).
 *
 *   node scripts/check-workflows.mjs
 */
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { ROOT } from '../tests/bin/root.mjs';

const read = ( name ) => parse( readFileSync( `${ ROOT }/.github/workflows/${ name }`, 'utf8' ) );
const problems = [];

/** GitHub's filter pattern → RegExp (whole-name match). *, **, ?, +, [] as in the GitHub docs. */
export function filterToRegExp( pattern ) {
	let out = '';
	for ( let i = 0; i < pattern.length; i++ ) {
		const c = pattern[ i ];
		if ( c === '*' ) {
			if ( pattern[ i + 1 ] === '*' ) {
				out += '.*';
				i++;
			} else {
				out += '[^/]*';
			}
		} else if ( c === '?' || c === '+' ) {
			out += c; // Zero or one / one or more of the preceding character.
		} else if ( c === '[' ) {
			const end = pattern.indexOf( ']', i );
			out += pattern.slice( i, end + 1 );
			i = end;
		} else {
			out += c.replace( /[.\\^$(){}|]/g, '\\$&' );
		}
	}
	return new RegExp( `^${ out }$` );
}

/** Whether a tag passes a list of filters: the last matching pattern decides; ! negates. */
export function passes( tag, patterns ) {
	let ok = false;
	for ( const p of patterns ) {
		const neg = p.startsWith( '!' );
		if ( filterToRegExp( neg ? p.slice( 1 ) : p ).test( tag ) ) ok = ! neg;
	}
	return ok;
}

const deploy = read( 'deploy-to-wpdotorg.yml' );
const on = deploy.on ?? deploy[ true ]; // YAML 1.1 reads a bare `on` key as true.
const triggers = Object.keys( on ?? {} );
if ( triggers.length !== 1 || triggers[ 0 ] !== 'push' || on.push.branches || ! Array.isArray( on.push.tags ) ) {
	problems.push( `deploy-to-wpdotorg.yml must trigger on tag pushes only (found: ${ JSON.stringify( on ) }).` );
} else {
	const tags = on.push.tags.map( String );
	for ( const t of [ '1.0.0', '1.2.3', '10.20.30' ] ) {
		if ( ! passes( t, tags ) ) problems.push( `deploy tag filter ${ JSON.stringify( tags ) } rejects ${ t }; plain X.Y.Z must deploy.` );
	}
	for ( const t of [ '1.0.0-alpha.1', '1.0.0-beta.2', '1.0.0-rc.1', '1.0.0-alpha', 'v1.0.0', '1.0', '1.0.0.1', '1.0.0+build', 'latest', 'release/1.0.0' ] ) {
		if ( passes( t, tags ) ) problems.push( `deploy tag filter ${ JSON.stringify( tags ) } lets ${ t } deploy.` );
	}
}
const steps = Object.values( deploy.jobs ?? {} ).flatMap( ( j ) => j.steps ?? [] );
const guard = steps.findIndex( ( s ) => /\^\[0-9\]\+\\\.\[0-9\]\+\\\.\[0-9\]\+\$/.test( String( s.run ?? '' ) ) );
const svn = steps.findIndex( ( s ) => /action-wordpress-plugin-deploy/.test( String( s.uses ?? '' ) ) );
if ( guard < 0 || svn < 0 || guard > svn ) problems.push( 'the deploy job must check the tag against ^[0-9]+\\.[0-9]+\\.[0-9]+$ before the SVN deploy step.' );

const assets = read( 'update-wpdotorg-assets.yml' );
const aon = assets.on ?? assets[ true ];
if ( JSON.stringify( aon ) !== JSON.stringify( { push: { branches: [ 'main' ] } } ) ) problems.push( 'update-wpdotorg-assets.yml must run on pushes to main only.' );

if ( problems.length ) {
	for ( const p of problems ) console.error( `check-workflows: ${ p }` );
	process.exit( 1 );
}
console.log( 'check-workflows: only plain X.Y.Z tags deploy; pre-releases do not; assets update only from main.' );
