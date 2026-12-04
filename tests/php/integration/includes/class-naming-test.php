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
				'name'    => 'Flareo AI',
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
