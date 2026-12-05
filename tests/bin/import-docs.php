<?php
/**
 * Import the public docs from a WordPress site's REST API into a local site (WP-CLI).
 *
 *   wp eval-file tests/bin/import-docs.php [source] [type ...] [rename=From:To ...]
 *   wp eval-file "$PWD/tests/bin/import-docs.php" https://docs.example.com doc integration rename=Old:Acme
 *
 * rename=From:To swaps a product name in titles and content (case-sensitive), and its lower case
 * in slugs, so the corpus names the product the eval questions and knowledge fixtures name (Acme),
 * and doc paths match the questions' expected paths (/docs/acme-…/). Repeat it for each product
 * name the source docs use.
 *
 * Upserts by slug (after the rename): title, content (raw block HTML as rendered), menu order, modified date. Needs
 * the post types registered (tests/fixtures/mu-plugins/flareo-dev-docs.php). Local sites
 * only: it refuses to run unless WP_ENVIRONMENT_TYPE is local or development.
 *
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	exit( 1 );
}
if ( ! in_array( wp_get_environment_type(), array( 'local', 'development' ), true ) ) {
	WP_CLI::error( 'Refusing to import: this is not a local or development site.' );
}

$flareo_source = rtrim( (string) ( $args[0] ?? '' ), '/' );
if ( '' === $flareo_source ) {
	WP_CLI::error( 'Pass the source site URL as the first argument.' );
}
$flareo_rename = array();
$flareo_types  = array();
foreach ( array_slice( (array) $args, 1 ) as $flareo_arg ) {
	if ( str_starts_with( (string) $flareo_arg, 'rename=' ) ) {
		$flareo_pair = explode( ':', substr( (string) $flareo_arg, 7 ), 2 );
		if ( 2 === count( $flareo_pair ) && '' !== $flareo_pair[0] ) {
			$flareo_rename[ $flareo_pair[0] ] = $flareo_pair[1];
		}
		continue;
	}
	$flareo_types[] = (string) $flareo_arg;
}
$flareo_types = $flareo_types ?: array( 'doc', 'integration' );

foreach ( $flareo_types as $flareo_type ) {
	if ( ! post_type_exists( $flareo_type ) ) {
		WP_CLI::error( "Post type {$flareo_type} is not registered here." );
	}
	$flareo_page  = 1;
	$flareo_count = 0;
	do {
		$flareo_url      = add_query_arg(
			array(
				'per_page' => 100,
				'page'     => $flareo_page,
				'_fields'  => 'id,slug,title,content,menu_order,modified_gmt,date_gmt,status',
			),
			"{$flareo_source}/wp-json/wp/v2/{$flareo_type}"
		);
		$flareo_response = wp_remote_get( $flareo_url, array( 'timeout' => 60 ) );
		if ( is_wp_error( $flareo_response ) || 200 !== wp_remote_retrieve_response_code( $flareo_response ) ) {
			WP_CLI::error( "Could not read {$flareo_url}" );
		}
		$flareo_items = json_decode( wp_remote_retrieve_body( $flareo_response ), true );
		foreach ( (array) $flareo_items as $flareo_item ) {
			$flareo_slug     = strtr( (string) $flareo_item['slug'], array_combine( array_map( 'strtolower', array_keys( $flareo_rename ) ), array_map( 'strtolower', array_values( $flareo_rename ) ) ) ?: array() );
			$flareo_existing = get_page_by_path( $flareo_slug, OBJECT, $flareo_type );
			$flareo_post     = array(
				'post_type'         => $flareo_type,
				'post_status'       => 'publish',
				'post_name'         => $flareo_slug,
				'post_title'        => strtr( html_entity_decode( (string) $flareo_item['title']['rendered'], ENT_QUOTES, 'UTF-8' ), $flareo_rename ),
				'post_content'      => strtr( (string) $flareo_item['content']['rendered'], $flareo_rename ),
				'menu_order'        => (int) ( $flareo_item['menu_order'] ?? 0 ),
				'post_date_gmt'     => (string) $flareo_item['date_gmt'],
				'post_modified_gmt' => (string) $flareo_item['modified_gmt'],
			);
			if ( $flareo_existing ) {
				$flareo_post['ID'] = $flareo_existing->ID;
			}
			kses_remove_filters();
			$flareo_id = wp_insert_post( wp_slash( $flareo_post ), true );
			kses_init_filters();
			if ( is_wp_error( $flareo_id ) ) {
				WP_CLI::warning( "{$flareo_item['slug']}: " . $flareo_id->get_error_message() );
				continue;
			}
			++$flareo_count;
		}
		$flareo_pages = (int) wp_remote_retrieve_header( $flareo_response, 'x-wp-totalpages' );
		++$flareo_page;
	} while ( $flareo_page <= $flareo_pages );
	WP_CLI::success( "{$flareo_count} {$flareo_type} posts imported from {$flareo_source}." );
}
flush_rewrite_rules( false );
