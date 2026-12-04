<?php
/**
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Integration;

use P21\Flareo\Admin\Admin_Page;
use P21\Flareo\Hooks;
use P21\Flareo\Knowledge\Knowledge_Base;
use P21\Flareo\Plugin;
use P21\Flareo\Schema;
use P21\Flareo\Settings;
use P21\Flareo\Tests\Support\Integration_Test_Case;

/**
 * Flareo AI 1.0.0-alpha.1 (Stage 0): the names Sigma's code was given, pinned. Flareo AI is a fresh
 * install base: nothing of Sigma or Delta Assistant is read, migrated or updated from GitHub.
 *
 * @covers \P21\Flareo\Hooks
 * @covers \P21\Flareo\Plugin
 * @covers \P21\Flareo\Schema
 */
final class Naming_Test extends Integration_Test_Case {

	public function test_the_plugin_header_names_flareo_ai_and_has_no_update_uri(): void {
		$headers = get_file_data(
			P21_FLAREO_FILE,
			array(
				'name'    => 'Plugin Name',
				'version' => 'Version',
				'domain'  => 'Text Domain',
				'wp'      => 'Requires at least',
				'php'     => 'Requires PHP',
				'uri'     => 'Update URI',
			)
		);
		$this->assertSame(
			array(
				'name'    => 'Flareo AI – Chatbot & Knowledge Base',
				'version' => P21_FLAREO_VERSION,
				'domain'  => 'flareo',
				'wp'      => '6.9',
				'php'     => '8.2',
				'uri'     => '',
			),
			$headers,
			'no Update URI: updates come from WordPress.org only (guideline 8)'
		);
		$this->assertSame( 'flareo.php', basename( P21_FLAREO_FILE ), 'the main file stays flareo/flareo.php' );
	}

	public function test_rest_namespace_admin_slugs_and_filters_are_prefixed(): void {
		$routes = array_keys( rest_get_server()->get_routes() );
		$this->assertContains( '/p21-flareo/v1/config', $routes );
		$this->assertEmpty( preg_grep( '#^/(sigma|delta-assistant)/#', $routes ), 'no old namespace' );
		$this->assertSame( array( 'flareo', 'flareo-knowledge', 'flareo-conversations' ), array( Admin_Page::SLUG, Admin_Page::KNOWLEDGE, Admin_Page::CONVERSATIONS ) );

		add_filter( 'p21_flareo_product_name', static fn(): string => 'New name' );
		add_filter( 'sigma_product_name', static fn(): string => 'Sigma name' );
		add_filter( 'delta_assistant_product_name', static fn(): string => 'Delta name' );
		$this->assertSame( 'New name', Hooks::filter( 'product_name', 'Default' ), 'only p21_flareo_* filters run' );
	}

	public function test_storage_names_are_p21_flareo(): void {
		global $wpdb;
		$this->assertSame( $wpdb->prefix . 'p21_flareo_conversations', Schema::conversations() );
		$this->assertSame( $wpdb->prefix . 'p21_flareo_messages', Schema::messages() );
		$this->assertSame( $wpdb->prefix . 'p21_flareo_counters', Schema::counters() );
		$this->assertSame( 'p21_flareo_schema_version', Schema::OPTION );
		$this->assertSame( 'p21_flareo_settings', Settings::OPTION );
		$this->assertSame( 'p21_flareo_entry', Knowledge_Base::POST_TYPE );
		$this->assertTrue( post_type_exists( 'p21_flareo_entry' ) );
		$this->assertFalse( post_type_exists( 'da_knowledge' ) );
		$this->assertSame( array( 'p21_flareo_view_logs', 'p21_flareo_reply' ), array( Plugin::CAP_VIEW, Plugin::CAP_REPLY ) );
		$this->assertSame( 'p21_flareo_version', Plugin::VERSION_OPTION );
	}

	public function test_old_sigma_and_delta_data_is_not_read(): void {
		update_option( 'delta_assistant_settings', array( 'bot_name' => 'Old Delta' ) );
		update_option( 'sigma_settings', array( 'bot_name' => 'Old Sigma' ) );
		Settings::flush();
		$this->assertSame( 'Assistant', Settings::bot_name(), 'a fresh install: no migration from Sigma or Delta Assistant' );
	}

	public function test_no_github_updater_and_no_switch_over_are_hooked(): void {
		$this->assertFalse( class_exists( 'P21\\Flareo\\Updater', false ) );
		$this->assertFalse( class_exists( 'P21\\Flareo\\Switch_Over', false ) );
		$this->assertFalse( has_action( 'pre_uninstall_plugin' ), 'nothing watches other plugins\' uninstalls' );
		foreach ( array( 'pre_set_site_transient_update_plugins', 'plugins_api', 'upgrader_pre_download' ) as $hook ) {
			global $wp_filter;
			$callbacks = isset( $wp_filter[ $hook ] ) ? wp_json_encode( array_keys( (array) $wp_filter[ $hook ]->callbacks ) ) . print_r( $wp_filter[ $hook ]->callbacks, true ) : ''; // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_print_r
			$this->assertStringNotContainsString( 'P21\\Flareo', (string) $callbacks, "{$hook}: no own updater" );
		}
	}

	public function test_freemius_is_opt_in_only_and_uses_the_bundled_icon(): void {
		$this->assertTrue( function_exists( 'p21_flareo_fs' ), 'Freemius ships in vendor/' );
		$fs = p21_flareo_fs();
		$this->assertFalse( $fs->is_registered(), 'no account before the admin opts in' );
		$icon = $fs->apply_filters( 'plugin_icon', false );
		$this->assertSame( P21_FLAREO_DIR . '/assets/plugin-icon.svg', wp_normalize_path( (string) $icon ), 'a local icon: Freemius never downloads one before the opt-in' );
		$this->assertFileExists( (string) $icon );
	}

	public function test_the_opt_in_says_what_is_shared_and_makes_no_offers(): void {
		$fs      = p21_flareo_fs();
		$message = (string) $fs->apply_filters( 'connect_message', 'SDK default: occasional offers' );
		$this->assertSame( esc_html( \P21\Flareo\Admin\Optin::text() ), $message );
		foreach ( array( 'first and last name and email address', 'address and title', 'WordPress and PHP versions', 'Freemius SDK versions', 'deactivated or uninstalled', 'plugins and themes', 'site content, your AI provider keys and your visitors&#039; chats are never shared', 'No offers and no marketing email', 'Skip shares nothing' ) as $part ) {
			$this->assertStringContainsString( $part, $message );
		}
		$this->assertStringStartsWith( 'Flareo is now Flareo AI', (string) $fs->apply_filters( 'connect_message_on_update', 'SDK default' ) );
		$this->assertStringContainsString( 'Share basic usage data with 21Press?', (string) $fs->apply_filters( 'connect-header', 'Never miss an important update' ) );
		$this->assertStringNotContainsString( 'special offers', (string) $fs->apply_filters( 'permission_user_tooltip', 'special offers' ) );
		$this->assertFalse( $fs->is_permission_requested( 'newsletter' ), 'no newsletter permission' );
	}

	/**
	 * What Flareo 0.5.0 (the confetti plugin) left on a site.
	 *
	 * @return int[] Flare post ids.
	 */
	private function confetti_site(): array {
		$ids = array();
		foreach ( array( 'publish', 'draft', 'trash' ) as $status ) {
			$id = (int) wp_insert_post(
				array(
					'post_type'   => 'p21-flareo-flare',
					'post_status' => $status,
					'post_title'  => "Flare ({$status})",
				)
			);
			update_post_meta( $id, 'p21_flareo_flare_active', 'yes' );
			update_post_meta( $id, 'p21_flareo_flare_version', '0.5.0' );
			$ids[] = $id;
		}
		update_option( 'p21_flareo_options', array( 'p21_flareo_trigger_delay' => 2 ) );
		update_option( 'p21_flareo_db_version', '0.5.0' );
		update_option( 'p21_flareo_previous_db_version', '0.4.0' );
		update_option( 'p21_flareo_queue_flush_rewrite_rules', 'yes' );
		update_option( 'default_flare_color', '#6B4DEC' );
		return $ids;
	}

	/**
	 * Run uninstall.php for this site.
	 */
	private function uninstall(): void {
		try {
			if ( ! function_exists( 'p21_flareo_uninstall_site' ) ) {
				if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
					define( 'WP_UNINSTALL_PLUGIN', 'flareo/flareo.php' );
				}
				require dirname( __DIR__, 4 ) . '/uninstall.php';
			} else {
				p21_flareo_uninstall_site();
			}
		} finally {
			get_role( 'administrator' )->add_cap( Plugin::CAP_VIEW );
			Schema::maybe_upgrade();
		}
	}

	public function test_1_0_names_never_collide_with_what_0_5_0_stored(): void {
		$ours = array_merge( array( Settings::OPTION, Schema::OPTION, Plugin::VERSION_OPTION, Knowledge_Base::POST_TYPE ) );
		foreach ( array( 'p21_flareo_options', 'p21_flareo_db_version', 'p21_flareo_previous_db_version', 'p21_flareo_queue_flush_rewrite_rules', 'p21-flareo-flare', 'default_flare_color' ) as $old ) {
			$this->assertNotContains( $old, $ours );
		}
	}

	public function test_uninstall_keeps_the_0_5_0_data_unless_delete_data_is_on(): void {
		$ids = $this->confetti_site();
		$this->settings( array( 'delete_on_uninstall' => false ) );
		$this->uninstall();
		foreach ( $ids as $id ) {
			$this->assertNotNull( get_post( $id ), 'kept with the data' );
		}
		$this->assertSame( '0.5.0', get_option( 'p21_flareo_db_version' ) );
		$this->assertSame( '#6B4DEC', get_option( 'default_flare_color' ) );
	}

	public function test_uninstall_with_delete_data_removes_the_0_5_0_flares_meta_and_options(): void {
		global $wpdb;
		$ids = $this->confetti_site();
		$this->settings( array( 'delete_on_uninstall' => true ) );
		$this->uninstall();
		foreach ( $ids as $id ) {
			$this->assertNull( get_post( $id ), 'every flare, trashed ones too' );
		}
		$this->assertSame( '0', (string) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->postmeta} WHERE post_id IN (%d, %d, %d)", ...$ids ) ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		foreach ( array( 'p21_flareo_options', 'p21_flareo_db_version', 'p21_flareo_previous_db_version', 'p21_flareo_queue_flush_rewrite_rules', 'default_flare_color' ) as $option ) {
			$this->assertFalse( get_option( $option ), $option );
		}
	}

	public function test_an_unprefixed_default_flare_color_of_another_plugin_stays(): void {
		update_option( 'default_flare_color', '#123456' ); // No p21_flareo_db_version: 0.5.0 never ran here.
		$this->settings( array( 'delete_on_uninstall' => true ) );
		$this->uninstall();
		$this->assertSame( '#123456', get_option( 'default_flare_color' ) );
	}

	public function test_an_update_from_flareo_0_5_0_installs_the_tables_and_leaves_the_confetti_data_alone(): void {
		global $wpdb;
		Schema::drop();
		update_option( 'p21_flareo_db_version', '0.5.0' ); // What 0.5.0 left behind.
		update_option( 'p21_flareo_options', array( 'p21_flareo_trigger_delay' => 2 ) );
		Schema::maybe_upgrade();
		$this->assertSame( Schema::VERSION, (int) get_option( Schema::OPTION ) );
		$this->assertSame( Schema::conversations(), $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', Schema::conversations() ) ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		$this->assertSame( '0.5.0', get_option( 'p21_flareo_db_version' ), 'the old option is not ours to change' );
		$this->assertSame( array( 'p21_flareo_trigger_delay' => 2 ), get_option( 'p21_flareo_options' ) );
		$this->assertSame( 'Assistant', Settings::bot_name() );
	}
}
