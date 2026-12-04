<?php
/**
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Integration;

use P21\Flareo\Conversations\Repository;
use P21\Flareo\Knowledge\Index;
use P21\Flareo\Rest\Visitor_Controller;
use P21\Flareo\Security\Ask_Slots;
use P21\Flareo\Security\Rate_Limiter;
use P21\Flareo\Settings;
use P21\Flareo\Tests\Support\Integration_Test_Case;
use P21\Flareo\Usage;
use P21\Flareo\Widget;

/**
 * The Stage 1 visitor contract (`contracts/rest-v1.md` §1, §2, §3.3, §3.5): the JSON reply,
 * request_id idempotency, the error codes, the monthly budget (W12), /config and the boot data.
 * Through the real controller, Answerer and Anthropic provider, with HTTP answered by the test.
 *
 * @covers \P21\Flareo\Rest\Visitor_Controller
 * @covers \P21\Flareo\Usage
 */
final class Ask_Contract_Test extends Integration_Test_Case {

	/**
	 * Captured SSE output.
	 *
	 * @var string
	 */
	private string $out = '';

	/**
	 * Calls to the provider's messages endpoint (not count_tokens).
	 *
	 * @var int
	 */
	private int $calls = 0;

	public function set_up(): void {
		parent::set_up();
		$this->doc( 'Snippets', '<p>Snippets runs small pieces of code. Switch on Snippets under Features.</p>' );
		$this->settings(
			array(
				'sources'       => array( 'post' ),
				'provider'      => 'anthropic',
				'anthropic_key' => 'sk-ant-test-key-0000',
			)
		);
		$this->out   = '';
		$this->calls = 0;
		add_filter(
			'p21_flareo_sse_sink',
			fn() => function ( string $text ): void {
				$this->out .= $text;
			}
		);
		$this->answer_http(
			function ( string $url ) {
				if ( str_contains( $url, 'count_tokens' ) ) {
					return self::json( 200, array( 'input_tokens' => 900 ) );
				}
				++$this->calls;
				return self::json(
					200,
					array(
						'model'       => 'claude-haiku-5-5',
						'stop_reason' => 'end_turn',
						'content'     => array(
							array(
								'type' => 'text',
								'text' => 'Switch it on under Features [1].',
							),
						),
						'usage'       => array(
							'input_tokens'  => 100,
							'output_tokens' => 10,
						),
					)
				);
			}
		);
		Index::rebuild_now();
		wp_set_current_user( 0 );
		$this->settings( array( 'admins_only' => false ) );
	}

	/**
	 * Answer the provider stream with these pieces; a true from on_tick cuts it like curl does.
	 *
	 * @param string[] $pieces Text pieces.
	 */
	private function provider_streams( array $pieces ): void {
		add_filter(
			'p21_flareo_stream_transport',
			fn() => function ( $url, $headers, $body, $on_chunk, $on_tick ) use ( $pieces ) {
				++$this->calls;
				$e = static fn( string $type, array $data ): string => "event: {$type}\ndata: " . wp_json_encode( array( 'type' => $type ) + $data ) . "\n\n";
				$on_chunk( $e( 'message_start', array( 'message' => array( 'model' => 'claude-haiku-5-5', 'usage' => array( 'input_tokens' => 50, 'cache_read_input_tokens' => 900, 'output_tokens' => 1 ) ) ) ) );
				foreach ( $pieces as $piece ) {
					$on_chunk( $e( 'content_block_delta', array( 'delta' => array( 'type' => 'text_delta', 'text' => $piece ) ) ) );
					if ( true === $on_tick() ) {
						return new \WP_Error( 'stream_aborted', 'Callback aborted', array( 'errno' => 42 ) );
					}
				}
				$on_chunk( $e( 'message_delta', array( 'delta' => array( 'stop_reason' => 'end_turn' ), 'usage' => array( 'output_tokens' => 30 ) ) ) );
				return array(
					'status'     => 200,
					'error_body' => '',
				);
			}
		);
	}

	/**
	 * POST /ask.
	 *
	 * @param string $uuid       Conversation.
	 * @param string $token      Token.
	 * @param string $request_id request_id ('' = none, an older widget).
	 * @param string $accept     Accept header.
	 * @param string $text       Question.
	 */
	private function ask( string $uuid, string $token, string $request_id, string $accept = 'application/json', string $text = 'How do I switch on snippets?' ): \WP_REST_Response {
		$body = array( 'text' => $text );
		if ( '' !== $request_id ) {
			$body['request_id'] = $request_id;
		}
		return $this->rest(
			'POST',
			"/conversations/{$uuid}/ask",
			$body,
			array(
				'X-Flareo-Token' => $token,
				'Accept'         => $accept,
			)
		);
	}

	/**
	 * The captured events.
	 *
	 * @return array<int, array{event: string, data: array}>
	 */
	private function events(): array {
		preg_match_all( "/event: (\\w+)\ndata: (.*)\n\n/", $this->out, $m, PREG_SET_ORDER );
		return array_map(
			static fn( array $x ): array => array(
				'event' => $x[1],
				'data'  => json_decode( $x[2], true ),
			),
			$m
		);
	}

	/**
	 * Messages of a conversation by sender.
	 *
	 * @param string $uuid   Conversation.
	 * @param string $sender visitor|ai.
	 * @return array<int, array<string, mixed>>
	 */
	private function messages( string $uuid, string $sender ): array {
		$repo = new Repository();
		$row  = $repo->find_by_uuid( $uuid );
		if ( ! $row ) {
			return array();
		}
		return array_values( array_filter( $repo->messages( (int) $row['id'] ), static fn( array $m ): bool => $sender === $m['sender'] ) );
	}

	/**
	 * This conversation's question counters and the site breaker.
	 *
	 * @param string $uuid Conversation.
	 * @return array<string, int>
	 */
	private static function counters( string $uuid ): array {
		return array(
			'day'    => Repository::counter_get( 'rl:ask_day:c:' . $uuid ),
			'hour'   => Repository::counter_get( 'rl:ask_hour:c:' . $uuid ),
			'global' => Repository::counter_get( 'rl:ask_global_hour:global' ),
		);
	}

	public function test_the_json_reply_has_the_contract_shape(): void {
		[ $uuid, $token ] = $this->conversation( false );
		$id               = wp_generate_uuid4();
		$response         = $this->ask( $uuid, $token, $id );
		$this->assertSame( 200, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( array( 'conversation', 'request_id', 'text', 'sources', 'cited', 'message', 'answered', 'handoff_requested', 'can_handoff', 'usage' ), array_keys( $data ) );
		$this->assertSame( $uuid, $data['conversation'] );
		$this->assertSame( $id, $data['request_id'] );
		$this->assertSame( $data['message']['body'], $data['text'] );
		$this->assertSame( 'Switch it on under Features [1].', $data['text'] );
		$this->assertSame( array( 'n', 'title', 'url' ), array_keys( $data['cited'][0] ), 'C1: full objects' );
		$this->assertSame( 'Snippets', $data['cited'][0]['title'] );
		$this->assertSame( array( 'tokens_in', 'tokens_out', 'cost_est' ), array_keys( $data['usage'] ) );
		$this->assertSame( 100, $data['usage']['tokens_in'] );
		$this->assertSame( 10, $data['usage']['tokens_out'] );
	}

	public function test_an_older_widget_without_request_id_gets_one_and_a_bad_one_is_refused(): void {
		[ $uuid, $token ] = $this->conversation( false );
		$data             = $this->ask( $uuid, $token, '' )->get_data();
		$this->assertTrue( wp_is_uuid( $data['request_id'], 4 ), 'the server makes one' );
		$bad = $this->ask( $uuid, $token, 'not-a-uuid' );
		$this->assertSame( 400, $bad->get_status() );
		$this->assertSame( 'invalid_request_id', $bad->get_data()['code'] );
	}

	public function test_a_repeat_after_the_first_finished_returns_the_stored_answer_with_no_ai_call(): void {
		[ $uuid, $token ] = $this->conversation( false );
		$id               = wp_generate_uuid4();
		$first            = $this->ask( $uuid, $token, $id )->get_data();
		$counters         = self::counters( $uuid );
		$usage            = Usage::month();
		$this->assertSame( 1, $this->calls );
		$this->assertSame( 1, $counters['day'] );

		$again = $this->ask( $uuid, $token, $id )->get_data();
		$this->assertSame( $first, $again, 'the same reply' );
		$this->assertSame( 1, $this->calls, 'no AI call' );
		$this->assertSame( $counters, self::counters( $uuid ), 'limits unchanged' );
		$this->assertSame( $usage, Usage::month(), 'usage unchanged' );
		$this->assertCount( 1, $this->messages( $uuid, 'visitor' ), 'one question' );
		$this->assertCount( 1, $this->messages( $uuid, 'ai' ), 'one answer' );

		// The stream try of the same request: a one-shot stream.
		$this->ask( $uuid, $token, $id, 'text/event-stream' );
		$events = $this->events();
		$this->assertSame( array( 'start', 'sources', 'delta', 'done' ), array_column( $events, 'event' ) );
		$this->assertSame( $id, $events[0]['data']['request_id'] );
		$this->assertSame( $first['text'], $events[2]['data']['text'] );
		$this->assertSame( $first, $events[3]['data'] );
		$this->assertSame( 1, $this->calls );
	}

	public function test_a_retry_after_an_abort_answers_once_and_counts_once(): void {
		$this->provider_streams( array( 'Switch it on under Features, then save. ', 'It runs on every page ', 'after you save the settings ', 'and clear the cache.' ) );
		$gone = false;
		add_filter(
			'p21_flareo_sse_aborted',
			static function () use ( &$gone ): bool {
				return $gone;
			}
		);
		$sink = function ( string $text ) use ( &$gone ): void {
			$this->out .= $text;
			if ( str_starts_with( $text, 'event: delta' ) ) {
				$gone = true; // The tab closes after the first piece.
			}
		};
		add_filter( 'p21_flareo_sse_sink', static fn() => $sink, 20 );
		[ $uuid, $token ] = $this->conversation( false );
		$id               = wp_generate_uuid4();
		$this->ask( $uuid, $token, $id, 'text/event-stream' );

		$this->assertNotContains( 'done', array_column( $this->events(), 'event' ) );
		$this->assertCount( 1, $this->messages( $uuid, 'visitor' ), 'the question stays (it was counted)' );
		$this->assertCount( 0, $this->messages( $uuid, 'ai' ), 'rule 3: no answer stored' );
		$this->assertSame( 1, Usage::month()['calls'], 'the tokens used are recorded' );
		$this->assertSame( 950, Usage::month()['input'] + Usage::month()['cache_read'] );
		$counters = self::counters( $uuid );
		$this->assertSame( 1, $counters['day'] );

		// The JSON retry with the same request_id.
		$retry = $this->ask( $uuid, $token, $id );
		$this->assertSame( 200, $retry->get_status() );
		$this->assertSame( $id, $retry->get_data()['request_id'] );
		$this->assertCount( 1, $this->messages( $uuid, 'visitor' ), 'not stored again' );
		$this->assertCount( 1, $this->messages( $uuid, 'ai' ) );
		$this->assertSame( $counters, self::counters( $uuid ), 'not counted again' );
	}

	public function test_a_double_click_while_the_first_runs_is_busy_and_stores_nothing(): void {
		[ $uuid, $token ] = $this->conversation();
		$id               = wp_generate_uuid4();
		// The first click's worker holds the conversation's answer slot.
		$slot              = Ask_Slots::names( $uuid, Rate_Limiter::ip_keys( Rate_Limiter::client_ip() ) )['conversation'][0];
		Ask_Slots::$locker = static fn( string $name ): bool => $name !== $slot;
		try {
			$busy = $this->ask( $uuid, $token, $id );
		} finally {
			Ask_Slots::$locker = null;
		}
		$this->assertSame( 429, $busy->get_status() );
		$this->assertSame( 'rate_limited', $busy->get_data()['code'] );
		$this->assertSame( 'busy', $busy->get_data()['data']['scope'] );
		$this->assertSame( 5, $busy->get_data()['data']['retry_after'] );
		$this->assertCount( 0, $this->messages( $uuid, 'visitor' ), 'busy stores nothing' );
		$this->assertSame( 0, self::counters( $uuid )['day'], 'busy counts nothing' );
		$this->assertSame( 0, $this->calls );
	}

	public function test_a_repeat_waits_for_a_running_first_request_then_answers_itself_once(): void {
		add_filter( 'p21_flareo_repeat_wait', static fn(): float => 0.3 );
		[ $uuid, $token ] = $this->conversation();
		$repo             = new Repository();
		$conversation     = $repo->find_by_uuid( $uuid );
		$id               = wp_generate_uuid4();
		// The first request stored its question and is still answering (on another worker).
		$repo->add_message_once( (int) $conversation['id'], 'visitor', 'How do I switch on snippets?', $id );
		Repository::counter_add( 'ask_run:' . $id, 90 );
		$counters = self::counters( $uuid );

		$started  = microtime( true );
		$response = $this->ask( $uuid, $token, $id );
		$this->assertGreaterThanOrEqual( 0.25, microtime( true ) - $started, 'it waited' );
		$this->assertSame( 200, $response->get_status(), 'then answered itself' );
		$this->assertSame( 1, $this->calls );
		$this->assertCount( 1, $this->messages( $uuid, 'visitor' ) );
		$this->assertCount( 1, $this->messages( $uuid, 'ai' ) );
		$this->assertSame( $counters, self::counters( $uuid ), 'a repeat never counts' );

		// Rule 4: when the first one lands too, it is not stored a second time.
		$this->assertNull( $repo->add_message_once( (int) $conversation['id'], 'ai', 'A later answer', $id ) );
		$this->assertCount( 1, $this->messages( $uuid, 'ai' ) );
	}

	public function test_a_repeat_answers_its_own_question_not_a_later_one(): void {
		[ $uuid, $token ] = $this->conversation();
		$repo             = new Repository();
		$conversation     = $repo->find_by_uuid( $uuid );
		$id               = wp_generate_uuid4();
		$repo->add_message_once( (int) $conversation['id'], 'visitor', 'First question about snippets', $id );
		$repo->add_message( (int) $conversation['id'], 'visitor', 'A later question' );
		$sent = array();
		add_filter(
			'pre_http_request',
			static function ( $pre, array $args ) use ( &$sent ) {
				$sent[] = (string) $args['body'];
				return $pre;
			},
			5,
			2
		);
		$this->ask( $uuid, $token, $id );
		$last = end( $sent );
		$this->assertStringContainsString( 'First question about snippets', $last );
		$this->assertStringNotContainsString( 'A later question', $last );
	}

	public function test_the_monthly_budget_stops_both_paths_before_anything_is_counted(): void {
		$this->settings( array( 'budget_month_usd' => 1 ) );
		Repository::counter_add( 'usage:' . gmdate( 'Ym' ) . ':cost_micro', DAY_IN_SECONDS, 1000000 );
		[ $uuid, $token ] = $this->conversation();
		foreach ( array( 'application/json', 'text/event-stream' ) as $accept ) {
			$response = $this->ask( $uuid, $token, wp_generate_uuid4(), $accept );
			$this->assertSame( 429, $response->get_status(), $accept );
			$this->assertSame( 'budget_reached', $response->get_data()['code'] );
			$this->assertSame( 'site_month', $response->get_data()['data']['scope'] );
			$next = strtotime( gmdate( 'Y-m-01', strtotime( gmdate( 'Y-m-01' ) . ' +1 month' ) ) . ' 00:00:00 UTC' );
			$this->assertEqualsWithDelta( $next - time(), $response->get_data()['data']['retry_after'], 5 );
		}
		$this->assertSame( '', $this->out, 'no stream opened' );
		$this->assertSame( 0, self::counters( $uuid )['day'] );
		$this->assertCount( 0, $this->messages( $uuid, 'visitor' ) );
		$this->assertSame( 0, $this->calls );

		$this->settings( array( 'budget_month_usd' => 0 ) );
		$this->assertSame( 200, $this->ask( $uuid, $token, wp_generate_uuid4() )->get_status(), '0 = no cap' );
	}

	public function test_old_codes_are_gone(): void {
		[ $uuid, $token ] = $this->conversation();
		$long             = $this->ask( $uuid, 'wrong-token', wp_generate_uuid4() );
		$this->assertSame( 'bad_token', $long->get_data()['code'] );
		$too = $this->ask( $uuid, $token, wp_generate_uuid4(), 'application/json', str_repeat( 'a', 2001 ) );
		$this->assertSame( 'too_long', $too->get_data()['code'] );
		$this->assertSame( 2000, $too->get_data()['data']['max'] );
		$this->settings( array( 'ai_enabled' => false ) );
		$off = $this->ask( $uuid, $token, wp_generate_uuid4() );
		$this->assertSame( 'no_provider', $off->get_data()['code'] );
		$this->assertSame( 'ai_off', $off->get_data()['data']['reason'] );
	}

	public function test_config_has_the_stage_1_fields(): void {
		$config = $this->rest( 'GET', '/config' )->get_data();
		$this->assertSame( 'clean', $config['theme'] );
		$this->assertSame( 'clean', $config['brand']['theme'] );
		$this->assertSame( 'popup', $config['mode'] );
		$this->assertSame( 'unknown', $config['streaming'], 'never tested' );
		$this->assertFalse( $config['poweredBy'] );
		$this->assertSame( '', $config['brand']['color_light'] );

		$this->settings(
			array(
				'theme'        => 'bold',
				'mode_default' => 'fullscreen',
				'powered_by'   => true,
			)
		);
		$config = $this->rest( 'GET', '/config' )->get_data();
		$this->assertSame( array( 'bold', 'fullscreen', true ), array( $config['theme'], $config['mode'], $config['poweredBy'] ) );
	}

	public function test_the_stream_test_result_is_stored_for_config_and_needs_manage_options(): void {
		$this->assertSame( 401, $this->rest( 'POST', '/admin/stream-test/result', array( 'first_ms' => 1, 'total_ms' => 5000 ) )->get_status() );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		$ok = $this->rest(
			'POST',
			'/admin/stream-test/result',
			array(
				'first_ms' => 300,
				'total_ms' => 5200,
			)
		);
		$this->assertSame( 'ok', $ok->get_data()['streaming'] );
		$this->assertSame( 'ok', Visitor_Controller::streaming() );
		$this->rest(
			'POST',
			'/admin/stream-test/result',
			array(
				'first_ms' => 5000,
				'total_ms' => 5100,
			)
		);
		$this->assertSame( 'buffered', $this->rest( 'GET', '/config' )->get_data()['streaming'] );
	}

	public function test_a_fresh_install_sends_empty_colours_in_the_boot_data(): void {
		delete_option( Settings::OPTION );
		Settings::flush();
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		wp_scripts()->remove( Widget::HANDLE );
		Widget::enqueue();
		$inline = implode( '', (array) wp_scripts()->get_data( Widget::HANDLE, 'before' ) );
		$this->assertSame( 1, preg_match( '/window\.FlareoWidget=(.*);$/s', $inline, $m ), 'boot data printed' );
		$boot = json_decode( $m[1], true );
		$this->assertSame( '', $boot['brand']['color_light'], 'ARCH: "" = the theme colour' );
		$this->assertSame( '', $boot['brand']['color_dark'] );
		$this->assertSame( 'clean', $boot['brand']['theme'] );
		$this->assertTrue( $boot['popup'] );
	}

	public function test_admin_usage_fills_the_days_and_sums_by_model(): void {
		Usage::record(
			array(
				'input'  => 1000,
				'output' => 100,
			),
			0.25,
			'claude-haiku-5-5'
		);
		Usage::record( array( 'input' => 10 ), 0.05, 'gpt-6-luna' );
		$this->assertSame( 401, $this->rest( 'GET', '/admin/usage' )->get_status() );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		$data = $this->rest( 'GET', '/admin/usage' )->get_data();
		$this->assertCount( 30, $data['days'], 'the last 30 days, gaps filled' );
		$this->assertSame( gmdate( 'Y-m-d' ), $data['to'] );
		$this->assertSame( 0, $data['days'][0]['calls'] );
		$today = end( $data['days'] );
		$this->assertSame( 2, $today['calls'] );
		$this->assertSame( 1010, $today['tokens_in'] );
		$this->assertSame( array( 'claude-haiku-5-5', 'gpt-6-luna' ), array_column( $data['by_model'], 'model' ) );
		$this->assertEqualsWithDelta( 0.3, $data['total']['cost_est'], 0.000001 );
		$this->assertEqualsWithDelta( 0.3, $data['month_cost_est'], 0.000001 );
		$this->assertSame( 0.0, $data['budget_month_usd'] );

		$this->assertSame( 400, $this->rest( 'GET', '/admin/usage?from=2026-01-01&to=2027-06-01' )->get_status(), 'over 366 days' );
		$this->assertSame( 400, $this->rest( 'GET', '/admin/usage?from=2026-13-01' )->get_status() );
	}
}
