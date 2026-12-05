<?php
/**
 * The wordpress.org screenshot site (WP-CLI, wp-env only): "Acme", a small shop help site with five help
 * pages and three knowledge entries, Flareo AI on the test provider (no key, no outside call).
 *
 * The site is served as http://acme.example (source cards then read "acme.example/…", not a local address):
 *
 *   npx wp-env --config=tests/env/wp-env.json run cli wp config set WP_HOME http://acme.example
 *   npx wp-env --config=tests/env/wp-env.json run cli wp config set WP_SITEURL http://acme.example
 *   npx wp-env --config=tests/env/wp-env.json run cli wp eval-file wp-content/plugins/flareo/tests/screenshots/seed.php
 *
 * The capture script maps acme.example to localhost:8899 inside its own Chromium. Afterwards, set both back to
 * http://localhost:8899 (or restart wp-env, which rewrites wp-config.php).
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
if ( 'http://acme.example' !== home_url() ) {
	WP_CLI::error( 'Set WP_HOME and WP_SITEURL to http://acme.example first (see the top of this file).' );
}

update_option( 'blogname', 'Acme' );
update_option( 'blogdescription', 'Handmade goods, shipped worldwide' );
global $wp_rewrite;
$wp_rewrite->set_permalink_structure( '/%postname%/' );
$wp_rewrite->flush_rules( false );

// The site's Additional CSS (Appearance → Editor → Styles): page text in a left column, so it ends before the open
// chat on the right. Site styling only; the chat box is not touched.
// As an admin: the styles post gets its theme term, and the CSS is kept (unfiltered_html).
wp_set_current_user( 1 );
$p21_flareo_gs_id = WP_Theme_JSON_Resolver::get_user_global_styles_post_id();
$p21_flareo_gs    = json_decode( (string) get_post_field( 'post_content', $p21_flareo_gs_id ), true );
$p21_flareo_gs    = is_array( $p21_flareo_gs ) ? $p21_flareo_gs : array( 'version' => 3, 'isGlobalStylesUserThemeJSON' => true );
$p21_flareo_gs['styles']['css'] = 'main .is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)), main.is-layout-constrained > :where(:not(.alignleft):not(.alignright):not(.alignfull)) { margin-left: 0 !important; }';
$p21_flareo_gs_ok = wp_update_post( wp_slash( array( 'ID' => $p21_flareo_gs_id, 'post_content' => wp_json_encode( $p21_flareo_gs ) ) ), true );
if ( is_wp_error( $p21_flareo_gs_ok ) || ! str_contains( (string) get_post_field( 'post_content', $p21_flareo_gs_id ), 'margin-left' ) ) {
	WP_CLI::error( 'Could not save the site CSS.' );
}

/** One block for a text part: "## " a heading, "- " lines a list, else a paragraph. */
function p21_flareo_shot_block( string $p ): string {
	if ( str_starts_with( $p, '## ' ) ) {
		return "<!-- wp:heading -->\n<h2 class=\"wp-block-heading\">" . esc_html( substr( $p, 3 ) ) . "</h2>\n<!-- /wp:heading -->";
	}
	if ( str_starts_with( $p, '- ' ) ) {
		$items = array_map( static fn( string $l ): string => "<!-- wp:list-item -->\n<li>" . esc_html( substr( $l, 2 ) ) . "</li>\n<!-- /wp:list-item -->", explode( "\n", $p ) );
		return "<!-- wp:list -->\n<ul class=\"wp-block-list\">" . implode( '', $items ) . "</ul>\n<!-- /wp:list -->";
	}
	return "<!-- wp:paragraph -->\n<p>" . esc_html( $p ) . "</p>\n<!-- /wp:paragraph -->";
}

$p21_flareo_pages = array(
	'shipping-to-canada' => array(
		'Shipping to Canada',
		"We ship every order to Canada with tracked delivery.\n\nStandard shipping takes 5 to 8 business days and costs 12 dollars. Express takes 2 to 3 business days and costs 29 dollars. Orders over 150 dollars ship free with Standard.\n\nYou get a tracking link by email as soon as the parcel leaves our workshop.\n\n## Packaging\n\nEvery piece is wrapped in recycled paper and packed in a double-walled box, so ceramics arrive in one piece.\n\nIf something arrives broken, send us a photo within 7 days and we ship a replacement at no cost.",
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
		// Ends on a list: the test provider quotes a page and adds "…", which after a full stop would read "....".
			"Each order has a tracking link in the shipping email. Updates can take a day to appear.\n\nYou can also find the link on:\n\n- your account page, under Orders",
	),
	'care-guide'         => array(
		'Caring for ceramics',
		"Our mugs and bowls are dishwasher and microwave safe. Hand-painted pieces last longer when washed by hand.\n\nAvoid sudden temperature changes, such as pouring boiling water into a cold mug.",
	),
);
foreach ( $p21_flareo_pages as $p21_flareo_slug => list( $p21_flareo_title, $p21_flareo_text ) ) {
	$p21_flareo_content = implode( "\n\n", array_map( 'p21_flareo_shot_block', explode( "\n\n", $p21_flareo_text ) ) );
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
// Start with no chats: below, a month of fixture chats; the capture script asks today's. Rate-limit counters
// are cleared so those questions are never refused.
global $wpdb;
$p21_flareo_repo = new \P21\Flareo\Conversations\Repository();
$p21_flareo_repo->delete( array_map( 'intval', (array) $wpdb->get_col( 'SELECT id FROM ' . \P21\Flareo\Schema::conversations() ) ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- Fixed table name; test site only.
$wpdb->query( 'DELETE FROM ' . \P21\Flareo\Schema::counters() ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- Fixed table name; test site only.

// Past month of chats, fixture data written for the screenshots (not traffic): about 4 to 7 conversations on
// weekdays and 1 to 3 at weekends, one or two answers each, so the Conversations list and the usage chart describe
// the same small shop. The capture script adds today's chats by really asking. Answers here are placeholders; the
// screenshots only show the first questions.
$p21_flareo_questions = array( 'Do you ship to Australia?', 'Can I change my delivery address?', 'How long does Express take to Canada?', 'Is the large bowl oven safe?', 'Can I return a gift?', 'My parcel has not moved for a week', 'How do I use a discount code?', 'Will the blue mugs be back in stock?', 'Can I order a custom glaze?', 'Are your prices in US dollars?', 'When will my refund arrive?', 'Do you sell gift cards?', 'Can I pick up my order in person?', 'Is the glaze food safe?' );
$p21_flareo_usage     = array();
$p21_flareo_n         = 0;
for ( $p21_flareo_d = 29; $p21_flareo_d >= 1; $p21_flareo_d-- ) {
	$p21_flareo_day   = gmdate( 'Y-m-d', time() - $p21_flareo_d * DAY_IN_SECONDS );
	$p21_flareo_count = (int) gmdate( 'N', strtotime( $p21_flareo_day ) ) >= 6 ? 1 + ( $p21_flareo_d % 3 ) : 4 + array( 1, 3, 0, 2, 1, 3, 2 )[ $p21_flareo_d % 7 ];
	for ( $p21_flareo_k = 0; $p21_flareo_k < $p21_flareo_count; $p21_flareo_k++, $p21_flareo_n++ ) {
		$p21_flareo_at      = gmdate( 'Y-m-d H:i:s', strtotime( $p21_flareo_day ) + ( 9 + 2 * $p21_flareo_k ) * HOUR_IN_SECONDS + ( $p21_flareo_n * 7 % 50 ) * MINUTE_IN_SECONDS );
		$p21_flareo_answers = 1 + ( $p21_flareo_n % 3 === 0 ? 1 : 0 );
		$p21_flareo_conv    = $p21_flareo_repo->create( hash( 'sha256', 'screenshot-' . $p21_flareo_n ), home_url( '/' ), 'en_US' );
		$p21_flareo_repo->add_message( (int) $p21_flareo_conv['id'], 'visitor', $p21_flareo_questions[ $p21_flareo_n % count( $p21_flareo_questions ) ] );
		$p21_flareo_repo->add_message( (int) $p21_flareo_conv['id'], 'ai', 'Fixture answer for the screenshots.' );
		if ( 2 === $p21_flareo_answers ) {
			$p21_flareo_repo->add_message( (int) $p21_flareo_conv['id'], 'visitor', 'Thanks. And how long does that take?' );
			$p21_flareo_repo->add_message( (int) $p21_flareo_conv['id'], 'ai', 'Fixture answer for the screenshots.' );
		}
		$wpdb->update( \P21\Flareo\Schema::conversations(), array( 'created_at' => $p21_flareo_at, 'updated_at' => $p21_flareo_at ), array( 'id' => (int) $p21_flareo_conv['id'] ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture dates; test site only.
		$wpdb->update( \P21\Flareo\Schema::messages(), array( 'created_at' => $p21_flareo_at ), array( 'conversation_id' => (int) $p21_flareo_conv['id'] ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Fixture dates; test site only.
		$p21_flareo_usage[ $p21_flareo_day ] = ( $p21_flareo_usage[ $p21_flareo_day ] ?? 0 ) + $p21_flareo_answers;
	}
}
// Today: the six answers the capture script asks for (the test provider records no usage itself).
$p21_flareo_usage[ gmdate( 'Y-m-d' ) ] = 6;

// Daily usage for those answers, 2,900 tokens in and 220 out each, priced with the plugin's own price list.
$wpdb->query( 'DELETE FROM ' . \P21\Flareo\Schema::usage() ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- Fixed table name; test site only.
foreach ( $p21_flareo_usage as $p21_flareo_day => $p21_flareo_calls ) {
	$p21_flareo_tok = array(
		'input'  => $p21_flareo_calls * 2900,
		'output' => $p21_flareo_calls * 220,
	);
	$wpdb->insert(
		\P21\Flareo\Schema::usage(),
		array(
			'day'        => $p21_flareo_day,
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
