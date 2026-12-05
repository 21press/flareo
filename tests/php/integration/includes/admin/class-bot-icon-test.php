<?php
/**
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Integration;

use P21\Flareo\Admin\Admin_Page;
use P21\Flareo\Admin\Bot_Icon;
use P21\Flareo\Plugin;
use P21\Flareo\Settings;
use P21\Flareo\Team\Avatars;
use P21\Flareo\Tests\Support\Integration_Test_Case;

/**
 * One bot icon (§8.8): the setting and the Settings header icon, from the shared icon files the
 * widget build imports. The wp-admin menu shows the Flareo AI mark instead (assets/menu-icon.svg).
 *
 * @covers \P21\Flareo\Admin\Bot_Icon
 * @covers \P21\Flareo\Admin\Admin_Page
 * @covers \P21\Flareo\Settings
 * @covers \P21\Flareo\Plugin
 */
final class Bot_Icon_Test extends Integration_Test_Case {

	public function set_up(): void {
		parent::set_up();
		Bot_Icon::flush();
		$this->answer_http( static fn( string $url ) => new \WP_Error( 'not_in_tests', $url ) );
	}

	public function tear_down(): void {
		foreach ( (array) glob( trailingslashit( (string) wp_get_upload_dir()['basedir'] ) . 'flareo/avatars/*' ) as $file ) {
			wp_delete_file( (string) $file );
		}
		parent::tear_down();
	}

	private function image(): int {
		$file = trailingslashit( sys_get_temp_dir() ) . 'flareo-icon-' . wp_generate_password( 8, false ) . '.png';
		$img  = imagecreatetruecolor( 200, 200 );
		imagefill( $img, 0, 0, imagecolorallocate( $img, 30, 120, 90 ) );
		imagepng( $img, $file );
		return (int) self::factory()->attachment->create_upload_object( $file );
	}

	/**
	 * The menu icon registered by Admin_Page::menu() for this request.
	 */
	private function registered_menu_icon(): string {
		global $menu, $submenu, $_wp_real_parent_file, $_registered_pages, $admin_page_hooks;
		$menu                 = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- A fresh admin menu per call.
		$submenu              = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$_wp_real_parent_file = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$_registered_pages    = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$admin_page_hooks     = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		Admin_Page::menu();
		foreach ( $menu as $item ) {
			if ( Admin_Page::SLUG === $item[2] ) {
				return (string) $item[6];
			}
		}
		return '';
	}

	/**
	 * The path data of a shared icon file.
	 *
	 * @param string $icon Icon.
	 */
	private static function path_of( string $icon ): string {
		$file = 'face' === $icon ? 'assets/bot-face.svg' : 'assets/icons/' . $icon . '.svg';
		preg_match( '/<path[^>]*\sd="([^"]+)"/', (string) file_get_contents( P21_FLAREO_DIR . '/' . $file ), $m ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		return $m[1];
	}

	public function test_the_menu_icon_is_the_flareo_mark_in_one_tintable_colour_whatever_the_bot_icon(): void {
		$first = '';
		foreach ( Bot_Icon::BUILTINS as $icon ) {
			$this->settings( array( 'launcher_icon' => $icon ) );
			$uri = $this->registered_menu_icon();
			$this->assertStringStartsWith( 'data:image/svg+xml;base64,', $uri, $icon );
			$first = '' === $first ? $uri : $first;
			$this->assertSame( $first, $uri, "{$icon}: the menu keeps the Flareo AI mark" );
		}
		$svg = (string) base64_decode( substr( $first, strlen( 'data:image/svg+xml;base64,' ) ) ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode
		$this->assertSame( trim( (string) file_get_contents( P21_FLAREO_DIR . '/assets/menu-icon.svg' ) ), $svg ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		// wp-admin's svg-painter rewrites fill="…", style="…" and fill:…; only. One fill, nothing else to miss.
		preg_match_all( '/fill="([^"]*)"/', $svg, $fills );
		$this->assertNotEmpty( $fills[1] );
		$this->assertSame( array( '#a7aaad' ), array_values( array_unique( $fills[1] ) ), 'one tintable fill colour (svg-painter rewrites every fill="…")' );
		$this->assertStringNotContainsString( 'style=', $svg );
		$this->assertStringNotContainsString( 'currentColor', $svg );
		$this->assertStringNotContainsString( 'stroke', $svg );
		$this->assertStringNotContainsString( ';', $svg, 'nothing for the fill:…; rewrite to over-match' );
	}

	public function test_image_uses_the_avatar_copy_and_a_missing_copy_falls_back_to_assistant(): void {
		$image = $this->image();
		$this->assertSame(
			200,
			$this->rest(
				'POST',
				'/admin/settings',
				array(
					'launcher_icon' => 'image',
					'bot_avatar'    => $image,
				)
			)->get_status()
		);
		$copy = Avatars::bot_url();
		$this->assertNotSame( '', $copy, 'the copy was made' );
		$this->assertSame(
			array(
				'kind' => 'image',
				'url'  => $copy,
			),
			Bot_Icon::header_icon()
		);

		foreach ( (array) glob( trailingslashit( (string) wp_get_upload_dir()['basedir'] ) . 'flareo/avatars/*' ) as $file ) {
			wp_delete_file( (string) $file );
		}
		$this->assertSame( 'assistant', Bot_Icon::current() );
		$this->settings( array( 'launcher_icon' => 'image' ) );
		$this->assertSame( 'builtin', Bot_Icon::header_icon()['kind'], 'no copy: the assistant icon, never a broken image' );
	}

	public function test_changing_the_setting_changes_the_header_icon_on_the_next_load(): void {
		$this->settings( array( 'launcher_icon' => 'chat' ) );
		$chat = Bot_Icon::header_icon()['url'];
		$this->assertSame( 200, $this->rest( 'POST', '/admin/settings', array( 'launcher_icon' => 'sparkles' ) )->get_status() );
		Bot_Icon::flush();
		$sparkles = Bot_Icon::header_icon()['url'];
		$this->assertNotSame( $chat, $sparkles );
		$this->assertStringContainsString( self::path_of( 'sparkles' ), (string) base64_decode( substr( $sparkles, 26 ) ) ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode
	}

	public function test_image_without_an_upload_is_refused_with_the_field_named(): void {
		$response = $this->rest( 'POST', '/admin/settings', array( 'launcher_icon' => 'image' ) );
		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'launcher_icon', $response->as_error()->get_error_data()['field'] );
		$this->assertSame( 'assistant', Settings::get( 'launcher_icon' ), 'nothing saved' );
		$this->assertSame( 400, $this->rest( 'POST', '/admin/settings', array( 'launcher_icon' => 'rocket' ) )->get_status() );
	}

	public function test_settings_lists_every_built_in_on_the_brand_disc(): void {
		$this->settings( array( 'color_light' => '#26292a' ) );
		$icons = $this->rest( 'GET', '/admin/settings' )->get_data()['bot_icons'];
		$this->assertSame( Bot_Icon::BUILTINS, array_keys( $icons ) );
		foreach ( $icons as $icon => $uri ) {
			$svg = (string) base64_decode( substr( $uri, 26 ) ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode
			$this->assertStringContainsString( 'fill="#26292a"', $svg, "{$icon}: the brand disc" );
			$this->assertStringContainsString( '#ffffff', $svg, "{$icon}: the mark in the on-brand colour" );
			$this->assertStringContainsString( self::path_of( $icon ), $svg, $icon );
		}
		$this->assertGreaterThanOrEqual( 3.0, Bot_Icon::ratio( '#26292a', Bot_Icon::on_brand( '#26292a' ) ) );
		foreach ( array( '#ffffff', '#f5c400', '#0057b8', '#777777' ) as $brand ) {
			$this->assertGreaterThanOrEqual( 3.0, Bot_Icon::ratio( $brand, Bot_Icon::on_brand( $brand ) ), "{$brand}: mark contrast at least 3:1" );
		}
	}
}
