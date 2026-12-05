<?php
/**
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Integration;

use P21\Flareo\Tests\Support\Integration_Test_Case;
use P21\Flareo\Widget;

/**
 * W8 (contract §1.6): the `[p21_flareo_chat]` shortcode, the `p21-flareo/chat` block, the popup's
 * placement rules, and no Flareo assets on a page without a chat.
 *
 * @covers \P21\Flareo\Widget
 */
final class Embed_Test extends Integration_Test_Case {

	public function set_up(): void {
		parent::set_up();
		if ( ! is_readable( P21_FLAREO_DIR . '/' . Widget::script_path() ) ) {
			$this->markTestSkipped( 'The widget is not built.' );
		}
		wp_scripts()->remove( Widget::HANDLE );
		wp_dequeue_script( Widget::HANDLE );
	}

	public function tear_down(): void {
		wp_dequeue_script( Widget::HANDLE );
		wp_scripts()->remove( Widget::HANDLE );
		if ( \WP_Block_Type_Registry::get_instance()->is_registered( Widget::BLOCK ) ) {
			unregister_block_type( Widget::BLOCK );
		}
		parent::tear_down();
	}

	/**
	 * Visit a post and run the front end's enqueue.
	 *
	 * @param int $id Post id.
	 */
	private function visit( int $id ): void {
		$this->go_to( (string) get_permalink( $id ) );
		Widget::reset();
		wp_dequeue_script( Widget::HANDLE );
		wp_scripts()->remove( Widget::HANDLE );
		Widget::enqueue();
	}

	/**
	 * The boot data printed for the script (the first `window.FlareoWidget=` and any later patches).
	 */
	private function inline(): string {
		return implode( '', (array) wp_scripts()->get_data( Widget::HANDLE, 'before' ) );
	}

	public function test_the_shortcode_renders_the_contract_markup_and_switches_the_popup_off(): void {
		$page = self::factory()->post->create(
			array(
				'post_type'    => 'page',
				'post_content' => '[p21_flareo_chat height="2000"]',
			)
		);
		$this->visit( $page );
		$this->assertTrue( wp_script_is( Widget::HANDLE, 'enqueued' ) );
		$this->assertStringContainsString( '"popup":false', $this->inline(), 'an embed in the content: no popup' );

		$html = do_shortcode( '[p21_flareo_chat height="2000"]' );
		$this->assertSame( '<div class="p21-flareo-chat" data-flareo-chat data-mode="inline" data-height="1200"></div>', $html, 'height clamped to 1200' );
		$this->assertStringContainsString( 'data-height="320"', do_shortcode( '[p21_flareo_chat height="10"]' ) );
		$this->assertSame( '<div class="p21-flareo-chat" data-flareo-chat data-mode="fullscreen"></div>', do_shortcode( '[p21_flareo_chat mode="fullscreen"]' ) );
		$this->assertStringContainsString( 'data-mode="inline"', do_shortcode( '[p21_flareo_chat mode="<script>"]' ), 'an unknown mode is inline' );
	}

	public function test_an_embed_outside_the_content_patches_the_popup_off(): void {
		$page = self::factory()->post->create( array( 'post_type' => 'page' ) );
		$this->visit( $page );
		$this->assertStringContainsString( '"popup":true', $this->inline() );
		do_shortcode( '[p21_flareo_chat]' ); // A template part or widget renders it later.
		$this->assertStringContainsString( 'window.FlareoWidget.popup=false', $this->inline() );
	}

	public function test_placement_rules_hide_the_popup_and_load_nothing(): void {
		$post = self::factory()->post->create();
		$page = self::factory()->post->create( array( 'post_type' => 'page' ) );
		$this->settings(
			array(
				'placement' => array(
					'where'       => 'post_types',
					'post_types'  => array( 'post' ),
					'exclude_ids' => array(),
				),
			)
		);
		$this->visit( $page );
		$this->assertFalse( wp_script_is( Widget::HANDLE, 'enqueued' ), 'a page type that is not chosen: no assets' );
		$this->visit( $post );
		$this->assertTrue( wp_script_is( Widget::HANDLE, 'enqueued' ) );

		$this->settings(
			array(
				'placement' => array(
					'where'       => 'all',
					'exclude_ids' => array( $post ),
				),
			)
		);
		$this->visit( $post );
		$this->assertFalse( wp_script_is( Widget::HANDLE, 'enqueued' ), 'an excluded ID: no assets' );
		$this->visit( $page );
		$this->assertTrue( wp_script_is( Widget::HANDLE, 'enqueued' ) );
	}

	public function test_an_embed_on_a_page_the_rules_hide_still_renders(): void {
		$page = self::factory()->post->create(
			array(
				'post_type'    => 'page',
				'post_content' => '[p21_flareo_chat]',
			)
		);
		$this->settings(
			array(
				'placement' => array(
					'where'       => 'all',
					'exclude_ids' => array( $page ),
				),
			)
		);
		$this->visit( $page );
		$this->assertTrue( wp_script_is( Widget::HANDLE, 'enqueued' ), 'embeds always render' );
		$this->assertStringContainsString( '"popup":false', $this->inline() );
	}

	public function test_admins_only_keeps_the_embed_from_visitors(): void {
		$this->settings( array( 'admins_only' => true ) );
		wp_set_current_user( 0 );
		$this->assertSame( '', do_shortcode( '[p21_flareo_chat]' ) );
		$this->assertFalse( wp_script_is( Widget::HANDLE, 'enqueued' ) );
	}

	public function test_the_block_registers_from_its_build_folder_and_renders_server_side(): void {
		$registry = \WP_Block_Type_Registry::get_instance();
		// From the real build folder: registered exactly when the build ships the block (A6).
		if ( $registry->is_registered( Widget::BLOCK ) ) {
			$registry->unregister( Widget::BLOCK );
		}
		Widget::register_embeds();
		$this->assertSame( is_readable( P21_FLAREO_DIR . '/build/block/block.json' ), $registry->is_registered( Widget::BLOCK ), 'registered exactly when the build has block.json' );
		if ( $registry->is_registered( Widget::BLOCK ) ) {
			$registry->unregister( Widget::BLOCK );
		}
		// From a fixture folder (the filter), whatever the build holds.
		add_filter( 'p21_flareo_block_dir', static fn(): string => P21_FLAREO_DIR . '/tests/php/fixtures/block' );
		Widget::register_embeds();
		$this->assertTrue( \WP_Block_Type_Registry::get_instance()->is_registered( Widget::BLOCK ) );
		$html = do_blocks( '<!-- wp:p21-flareo/chat {"mode":"inline","height":480,"align":"wide"} /-->' );
		$this->assertStringContainsString( 'class="p21-flareo-chat alignwide wp-block-p21-flareo-chat"', $html );
		$this->assertStringContainsString( 'data-flareo-chat data-mode="inline" data-height="480"', $html );
		$this->assertTrue( wp_script_is( Widget::HANDLE, 'enqueued' ) );
	}
}
