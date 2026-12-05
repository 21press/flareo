<?php
/**
 * The wordpress.org screenshot site (WP-CLI, wp-env only): "Acme", a small shop help site with five help
 * pages and three knowledge entries, Flareo AI on the test provider (no key, no outside call).
 *
 *   npx wp-env --config=tests/env/wp-env.json run cli wp eval-file wp-content/plugins/flareo/tests/screenshots/seed.php
 *
 * Then `node tests/screenshots/capture.mjs`. Everything here is fixture content written for the screenshots.
 * Re-running replaces it (pages and entries are matched by slug). Local sites only.
 *
 * No strict_types: wp eval-file evaluates the file as code, where a declare is not allowed.
 *
 * @package P21\Flareo\Tests
 */


if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	exit( 1 );
}
if ( ! in_array( wp_get_environment_type(), array( 'local', 'development' ), true ) ) {
	WP_CLI::error( 'Refusing to seed: this is not a local or development site.' );
}

update_option( 'blogname', 'Acme' );
update_option( 'blogdescription', 'Handmade goods, shipped worldwide' );
global $wp_rewrite;
$wp_rewrite->set_permalink_structure( '/%postname%/' );
$wp_rewrite->flush_rules( false );

$p21_flareo_pages = array(
	'shipping-to-canada' => array(
		'Shipping to Canada',
		"We ship every order to Canada with tracked delivery.\n\nStandard shipping takes 5 to 8 business days and costs 12 dollars. Express takes 2 to 3 business days and costs 29 dollars. Orders over 150 dollars ship free with Standard.\n\nYou get a tracking link by email as soon as the parcel leaves our workshop.",
	),
	'duties-and-taxes'   => array(
		'Duties and taxes for international orders',
		"For orders to Canada, the United Kingdom and the European Union, duties and import taxes are included at checkout. You pay nothing more on delivery.\n\nFor other countries, the carrier may collect duties when the parcel arrives. The amount depends on your country's rules.",
	),
	'returns-and-refunds' => array(
		'Returns and refunds',
		"You can return any item within 30 days of delivery, unused and in its original packaging.\n\nStart a return from your order page. We email a prepaid label for Canada and the United States; other countries pay the return postage. We refund to your card within 5 business days of receiving the item.",
	),
	'order-tracking'     => array(
		'Tracking your order',
		"Every order has a tracking link in the shipping email. You can also open your order page and choose Track parcel.\n\nTracking updates can take 24 hours to appear after the parcel leaves our workshop.",
	),
	'care-guide'         => array(
		'Caring for ceramics',
		"Our mugs and bowls are dishwasher and microwave safe. Hand-painted pieces last longer when washed by hand.\n\nAvoid sudden temperature changes, such as pouring boiling water into a cold mug.",
	),
);
foreach ( $p21_flareo_pages as $p21_flareo_slug => list( $p21_flareo_title, $p21_flareo_text ) ) {
	$p21_flareo_content = implode( "\n\n", array_map( static fn( string $p ): string => "<!-- wp:paragraph -->\n<p>" . esc_html( $p ) . "</p>\n<!-- /wp:paragraph -->", explode( "\n\n", $p21_flareo_text ) ) );
	$p21_flareo_found   = get_page_by_path( $p21_flareo_slug, OBJECT, 'page' );
	wp_insert_post(
		array(
			'ID'           => $p21_flareo_found ? $p21_flareo_found->ID : 0,
			'post_type'    => 'page',
			'post_status'  => 'publish',
			'post_name'    => $p21_flareo_slug,
			'post_title'   => $p21_flareo_title,
			'post_content' => $p21_flareo_content,
		)
	);
}

// Only the fixture pages are published (the site menu lists them all).
foreach ( get_posts( array( 'post_type' => 'page', 'post_status' => 'publish', 'numberposts' => -1 ) ) as $p21_flareo_page ) {
	if ( ! isset( $p21_flareo_pages[ $p21_flareo_page->post_name ] ) ) {
		wp_update_post( array( 'ID' => $p21_flareo_page->ID, 'post_status' => 'draft' ) );
	}
}

$p21_flareo_entries = array(
	'gift-wrapping' => array( 'Gift wrapping', "Gift wrapping costs 5 dollars per order. Choose it at checkout and add a note of up to 200 characters; we hand-write it on a card.\n\nWe never put prices in a wrapped parcel." ),
	'support-hours' => array( 'Support hours', 'The team answers email Monday to Friday, 9:00 to 17:00 Eastern Time, and replies within one business day.' ),
	'holiday-dates' => array( 'Holiday order dates', 'Order by December 12 for delivery in Canada before December 24, or by December 15 with Express.' ),
);
// Only the fixture entries exist.
foreach ( get_posts( array( 'post_type' => 'p21_flareo_entry', 'post_status' => 'any', 'numberposts' => -1 ) ) as $p21_flareo_entry ) {
	if ( ! isset( $p21_flareo_entries[ $p21_flareo_entry->post_name ] ) ) {
		wp_delete_post( $p21_flareo_entry->ID, true );
	}
}
foreach ( $p21_flareo_entries as $p21_flareo_slug => list( $p21_flareo_title, $p21_flareo_text ) ) {
	$p21_flareo_found = get_page_by_path( $p21_flareo_slug, OBJECT, 'p21_flareo_entry' );
	wp_insert_post(
		array(
			'ID'           => $p21_flareo_found ? $p21_flareo_found->ID : 0,
			'post_type'    => 'p21_flareo_entry',
			'post_status'  => 'publish',
			'post_name'    => $p21_flareo_slug,
			'post_title'   => $p21_flareo_title,
			'post_content' => $p21_flareo_text,
		)
	);
}

$p21_flareo_saved = \P21\Flareo\Settings::update(
	array(
		'enabled'      => true,
		'admins_only'  => false,
		'provider'     => 'mock',
		'sources'      => array( 'page' ),
		'brand_name'   => 'Acme',
		'support_email' => 'help@acme.example',
		'theme'        => 'clean',
		'powered_by'   => false,
	)
);
if ( is_wp_error( $p21_flareo_saved ) ) {
	WP_CLI::error( $p21_flareo_saved->get_error_message() );
}
// Start with no chats: the capture script asks the questions the screenshots show. Rate-limit counters
// are cleared so those questions are never refused.
global $wpdb;
$p21_flareo_repo = new \P21\Flareo\Conversations\Repository();
$p21_flareo_repo->delete( array_map( 'intval', (array) $wpdb->get_col( 'SELECT id FROM ' . \P21\Flareo\Schema::conversations() ) ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- Fixed table name; test site only.
$wpdb->query( 'DELETE FROM ' . \P21\Flareo\Schema::counters() ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- Fixed table name; test site only.

// Daily usage: the test provider records no tokens, so the chart is filled from the admin test fixture's
// series (apps/admin/dev/mock-api.ts usageReport: calls per day, 2,900 tokens in and 220 out per call), priced
// with the plugin's own price list. Labelled fixture data, not traffic.
$wpdb->query( 'DELETE FROM ' . \P21\Flareo\Schema::usage() ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- Fixed table name; test site only.
for ( $p21_flareo_i = 0; $p21_flareo_i < 30; $p21_flareo_i++ ) {
	$p21_flareo_calls = array( 12, 30, 41, 0, 8, 22, 55 )[ $p21_flareo_i % 7 ] + ( $p21_flareo_i % 5 );
	$p21_flareo_tok   = array(
		'input'  => $p21_flareo_calls * 2900,
		'output' => $p21_flareo_calls * 220,
	);
	$wpdb->insert(
		\P21\Flareo\Schema::usage(),
		array(
			'day'        => gmdate( 'Y-m-d', time() - ( 29 - $p21_flareo_i ) * DAY_IN_SECONDS ),
			'surface'    => 'chatbot',
			'subject'    => 0,
			'model'      => 'claude-haiku-5-5',
			'calls'      => $p21_flareo_calls,
			'estimated'  => 0,
			'tokens_in'  => $p21_flareo_tok['input'],
			'tokens_out' => $p21_flareo_tok['output'],
			'cost_est'   => \P21\Flareo\Pricing::cost( 'claude-haiku-5-5', $p21_flareo_tok ),
		)
	);
}

WP_CLI::runcommand( 'p21-flareo index --rebuild', array( 'return' => true ) );
// The rebuild finishes in a job due 20 s later (Index::ACTION_FINALIZE); run it, so Knowledge shows the built index.
WP_CLI::runcommand( 'action-scheduler run --group=' . \P21\Flareo\Knowledge\Index::GROUP, array( 'return' => true, 'exit_error' => false ) );
sleep( 21 );
WP_CLI::runcommand( 'action-scheduler run --group=' . \P21\Flareo\Knowledge\Index::GROUP, array( 'return' => true, 'exit_error' => false ) );
WP_CLI::success( 'Acme screenshot site seeded and indexed.' );
