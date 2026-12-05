<?php
/**
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Integration;

use P21\Flareo\Conversations\Repository;
use P21\Flareo\Privacy\Privacy;
use P21\Flareo\Schema;
use P21\Flareo\Tests\Support\Integration_Test_Case;

/**
 * Retention purge, exporter, eraser, and the tables themselves (§6, §11).
 *
 * @covers \P21\Flareo\Privacy\Privacy
 * @covers \P21\Flareo\Schema
 */
final class Privacy_Test extends Integration_Test_Case {

	private function handed_off( string $email ): string {
		[ $uuid, $token ] = $this->conversation();
		$this->rest( 'POST', "/conversations/{$uuid}/handoff", array( 'name' => 'Ann', 'email' => $email, 'text' => 'My question' ), array( 'X-Flareo-Token' => $token ) );
		return $uuid;
	}

	/** The suggested privacy policy text, as WordPress takes it on admin_init in wp-admin. */
	private static function policy(): string {
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		require_once ABSPATH . 'wp-admin/includes/class-wp-privacy-policy-content.php';
		$store = new \ReflectionProperty( \WP_Privacy_Policy_Content::class, 'policy_content' );
		$store->setAccessible( true ); // phpcs:ignore Generic.PHP.DeprecatedFunctions -- Needed before PHP 8.1 semantics; harmless after.
		$store->setValue( null, array() );
		set_current_screen( 'dashboard' );
		$GLOBALS['wp_current_filter'][] = 'admin_init'; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- WordPress only takes policy text on admin_init.
		try {
			Privacy::policy_text();
			return implode( '', array_column( (array) $store->getValue(), 'policy_text' ) );
		} finally {
			array_pop( $GLOBALS['wp_current_filter'] );
			$store->setValue( null, array() );
			set_current_screen( 'front' );
		}
	}

	public function test_the_policy_text_names_the_processors_actually_used(): void {
		$this->settings(
			array(
				'provider'   => 'google',
				'google_key' => 'AIza-test-key-0000',
			)
		);
		$text = self::policy();
		$this->assertStringContainsString( 'is sent to Google,', $text, 'audit M3: not "Anthropic" for every provider' );
		$this->assertStringNotContainsString( 'Anthropic', $text );
		$this->assertStringNotContainsString( 'Turnstile', $text );
		$this->assertStringNotContainsString( 'numbers used for search', $text, 'Google embeds too: one processor' );

		$this->settings(
			array(
				'provider'       => 'anthropic',
				'anthropic_key'  => 'sk-ant-test-0000',
				'embed_provider' => 'openai',
				'openai_key'     => 'sk-test-0000',
			)
		);
		$text = self::policy();
		$this->assertStringContainsString( 'is sent to Anthropic,', $text );
		$this->assertStringContainsString( 'also sent to OpenAI, which turns it into numbers used for search', $text, 'the embeddings provider when it differs' );

		$this->settings(
			array(
				'provider'       => 'compatible',
				'embed_provider' => 'none',
				'compatible'     => array( 'preset' => 'mistral' ),
			)
		);
		$this->assertStringContainsString( 'is sent to Mistral,', self::policy(), 'the preset name' );

		$this->settings(
			array(
				'compatible' => array(
					'preset'   => 'custom',
					'base_url' => 'https://llm.example.net/v1',
				),
			)
		);
		$this->assertStringContainsString( 'is sent to llm.example.net,', self::policy(), 'else the host' );

		$this->settings(
			array(
				'turnstile_enabled'  => true,
				'turnstile_site_key' => '1x00000000000000000000AA',
				'turnstile_secret'   => '1x0000000000000000000000000000000AA',
			)
		);
		$this->assertStringContainsString( 'Cloudflare Turnstile', self::policy() );
	}

	public function test_the_tables_exist_with_the_release_2_columns(): void {
		global $wpdb;
		$columns = $wpdb->get_col( 'SHOW COLUMNS FROM ' . Schema::conversations() ); // phpcs:ignore WordPress.DB
		foreach ( array( 'uuid', 'token_hash', 'status', 'assigned_user_id', 'deadline_at', 'first_agent_reply_at' ) as $column ) {
			$this->assertContains( $column, $columns );
		}
		$this->assertSame( Schema::VERSION, (int) get_option( Schema::OPTION ) );
	}

	public function test_the_exporter_returns_the_chats_of_an_email(): void {
		$this->handed_off( 'ann@example.test' );
		$this->handed_off( 'bob@example.test' );
		$export = Privacy::export( 'ann@example.test' );
		$this->assertCount( 1, $export['data'] );
		$this->assertStringContainsString( 'My question', (string) wp_json_encode( $export['data'] ) );
		$this->assertTrue( $export['done'] );
	}

	public function test_the_eraser_deletes_the_chats_of_an_email_and_their_messages(): void {
		global $wpdb;
		$uuid = $this->handed_off( 'ann@example.test' );
		$id   = ( new Repository() )->find_by_uuid( $uuid )['id'];
		$this->handed_off( 'bob@example.test' );
		$this->assertTrue( Privacy::erase( 'ann@example.test' )['items_removed'] );
		$this->assertNull( ( new Repository() )->find_by_uuid( $uuid ) );
		$this->assertSame( 0, (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . Schema::messages() . ' WHERE conversation_id = %d', $id ) ) ); // phpcs:ignore WordPress.DB
		$this->assertCount( 1, Privacy::export( 'bob@example.test' )['data'], 'other visitors keep theirs' );
	}

	public function test_the_purge_deletes_only_chats_older_than_the_retention_period(): void {
		global $wpdb;
		$this->settings( array( 'retention_days' => 30 ) );
		$old = $this->handed_off( 'old@example.test' );
		$new = $this->handed_off( 'new@example.test' );
		$wpdb->update( Schema::conversations(), array( 'updated_at' => gmdate( 'Y-m-d H:i:s', time() - 31 * DAY_IN_SECONDS ) ), array( 'uuid' => $old ) ); // phpcs:ignore WordPress.DB
		$this->assertSame( 1, Privacy::purge() );
		$this->assertNull( ( new Repository() )->find_by_uuid( $old ) );
		$this->assertNotNull( ( new Repository() )->find_by_uuid( $new ) );
	}

	public function test_the_purge_runs_daily(): void {
		$this->assertNotFalse( wp_next_scheduled( 'p21_flareo_purge' ) );
	}
}
