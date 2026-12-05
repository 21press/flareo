<?php
/**
 * Retrieval evals (W2, W3): is the right doc in the top 3 for each doc question? No chat model is
 * called; hybrid mode calls the embedding provider once per question.
 *
 *   wp eval-file tests/evals/retrieval.php [mode=keyword|hybrid] [engine=fulltext|bm25] [top=3]
 *
 * Gates (STAGE-1 W2, W3): keyword ≥ 75%, hybrid ≥ 90%. Run on a local site with the docs imported
 * (tests/bin/import-docs.php) and the index built (`wp p21-flareo index --rebuild`).
 *
 * @package P21\Flareo\Tests
 */

use P21\Flareo\Knowledge\Chunks;
use P21\Flareo\Knowledge\Search;

if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	exit( 1 );
}

$flareo_opts = array(
	'mode'   => 'keyword',
	'engine' => '',
	'top'    => 3,
);
foreach ( (array) $args as $flareo_arg ) {
	if ( preg_match( '/^(mode|engine|top)=(.+)$/', (string) $flareo_arg, $flareo_m ) ) {
		$flareo_opts[ $flareo_m[1] ] = $flareo_m[2];
	}
}
// Hybrid: the embedding key comes from the environment for this command only, never stored.
foreach ( array(
	'openai' => 'OPENAI_API_KEY',
	'google' => 'GEMINI_API_KEY',
) as $flareo_provider => $flareo_env ) {
	$flareo_key = (string) getenv( $flareo_env );
	if ( 'hybrid' === $flareo_opts['mode'] && '' !== $flareo_key ) {
		add_filter( 'p21_flareo_api_key', static fn( $key, $provider ) => $provider === $flareo_provider ? $flareo_key : $key, 10, 2 );
		add_filter( 'option_' . \P21\Flareo\Settings::OPTION, static fn( $value ) => array_merge( is_array( $value ) ? $value : array(), array( 'embed_provider' => $flareo_provider ) ) );
		\P21\Flareo\Settings::flush();
		break;
	}
}
if ( 'hybrid' === $flareo_opts['mode'] ) {
	// Embed what the index lacks for this model first (local site only; costs a few cents on the fixture).
	while ( \P21\Flareo\Knowledge\Index::embed_step() > 0 ) {
		WP_CLI::log( 'Embedded a batch.' );
	}
	$flareo_counts = \P21\Flareo\Knowledge\Index::counts();
	if ( $flareo_counts['embedded'] < $flareo_counts['chunks'] ) {
		WP_CLI::error( sprintf( 'Only %d of %d chunks are embedded: check the key.', $flareo_counts['embedded'], $flareo_counts['chunks'] ) );
	}
}
if ( '' !== $flareo_opts['engine'] ) {
	add_filter( 'p21_flareo_keyword_engine', static fn(): string => (string) $flareo_opts['engine'] );
}

$flareo_questions = json_decode( (string) file_get_contents( __DIR__ . '/questions.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Local fixture.
$flareo_pass      = 0;
$flareo_rows      = array();
foreach ( (array) $flareo_questions['doc'] as $flareo_q ) {
	$flareo_ranked = Search::rank( (string) $flareo_q['q'], (string) $flareo_opts['mode'] );
	$flareo_chunks = Chunks::get( array_keys( $flareo_ranked ) );
	$flareo_urls   = array();
	foreach ( array_keys( $flareo_ranked ) as $flareo_id ) {
		$flareo_url = (string) ( $flareo_chunks[ $flareo_id ]['url'] ?? '' );
		if ( '' !== $flareo_url && ! in_array( $flareo_url, $flareo_urls, true ) ) {
			$flareo_urls[] = $flareo_url;
		}
	}
	$flareo_top = array_slice( $flareo_urls, 0, (int) $flareo_opts['top'] );
	$flareo_ok  = false;
	foreach ( (array) $flareo_q['expect'] as $flareo_path ) {
		foreach ( $flareo_top as $flareo_url ) {
			if ( str_ends_with( untrailingslashit( (string) wp_parse_url( $flareo_url, PHP_URL_PATH ) ), untrailingslashit( (string) $flareo_path ) ) ) {
				$flareo_ok = true;
			}
		}
	}
	$flareo_pass  += $flareo_ok ? 1 : 0;
	$flareo_rows[] = array(
		'ok'       => $flareo_ok ? 'yes' : 'NO',
		'via'      => (string) ( Search::$last['fallback'] ?? '' ),
		'question' => mb_substr( (string) $flareo_q['q'], 0, 60 ),
		'expect'   => implode( ' ', (array) $flareo_q['expect'] ),
		'top'      => implode( ' ', array_map( static fn( string $u ): string => (string) wp_parse_url( $u, PHP_URL_PATH ), $flareo_top ) ),
	);
}
\WP_CLI\Utils\format_items( 'table', $flareo_rows, array( 'ok', 'via', 'question', 'expect', 'top' ) );
$flareo_total = count( $flareo_rows );
WP_CLI::log( sprintf( 'Mode %s, engine %s: %d/%d (%.0f%%) with the right doc in the top %d.', $flareo_opts['mode'], Search::$last['keyword'] ?? '?', $flareo_pass, $flareo_total, $flareo_total ? 100 * $flareo_pass / $flareo_total : 0, (int) $flareo_opts['top'] ) );
