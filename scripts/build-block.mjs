#!/usr/bin/env node
/**
 * Build the block editor UI (apps/block, A6) into build/block/: block.json, index.js, index.css and index.asset.php,
 * the files register_block_type( P21_FLAREO_DIR . '/build/block' ) reads (contracts/rest-v1.md §1.6).
 * index.js runs on the editor's own globals (wp.blocks, wp.blockEditor, wp.components, wp.element, wp.i18n): nothing
 * bundled from npm, nothing loaded from elsewhere. Identifiers stay unminified so `wp i18n make-pot` finds __().
 */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath( new URL( '..', import.meta.url ) );
const src = join( root, 'apps/block/src' );
const out = join( root, 'build/block' );
if ( ! existsSync( join( src, 'index.tsx' ) ) ) {
	console.log( 'apps/block is not here yet: the block is not built.' );
	process.exit( 0 );
}
rmSync( out, { recursive: true, force: true } );
mkdirSync( out, { recursive: true } );

await build( {
	entryPoints: [ join( src, 'index.tsx' ) ],
	outfile: join( out, 'index.js' ),
	bundle: true,
	format: 'iife',
	target: 'es2019',
	jsxFactory: 'wp.element.createElement',
	jsxFragment: 'wp.element.Fragment',
	minifyWhitespace: true,
	minifySyntax: true,
	legalComments: 'none',
	logLevel: 'warning',
} );
await build( { entryPoints: [ join( src, 'index.css' ) ], outfile: join( out, 'index.css' ), minify: true, logLevel: 'warning' } );
copyFileSync( join( src, 'block.json' ), join( out, 'block.json' ) );

// The dependency list WordPress enqueues before index.js; the version busts caches when the script changes.
const js = readFileSync( join( out, 'index.js' ) );
const deps = [ 'wp-block-editor', 'wp-blocks', 'wp-components', 'wp-element', 'wp-i18n' ];
const version = createHash( 'sha256' ).update( js ).update( readFileSync( join( out, 'index.css' ) ) ).digest( 'hex' ).slice( 0, 20 );
writeFileSync(
	join( out, 'index.asset.php' ),
	`<?php return array( 'dependencies' => array( ${ deps.map( ( d ) => `'${ d }'` ).join( ', ' ) } ), 'version' => '${ version }' );\n`
);
console.log( `block: index.js ${ ( js.length / 1024 ).toFixed( 1 ) } KB raw → build/block/` );
