<?php
/**
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Unit;

use Brain\Monkey\Functions;
use P21\Flareo\AI\Answer;
use P21\Flareo\AI\Google_Provider;
use P21\Flareo\AI\OpenAI_Provider;
use P21\Flareo\AI\Prompt;
use P21\Flareo\Tests\Support\Source;
use P21\Flareo\Tests\Support\Unit_Test_Case;

/**
 * W4 contract tests: the Google adapter and the OpenAI-compatible profiles against the response
 * fixtures in tests/php/fixtures/providers (see the README there: shaped from the API references,
 * to be replaced by recorded bodies), with mocked HTTP.
 *
 * @covers \P21\Flareo\AI\Google_Provider
 * @covers \P21\Flareo\AI\OpenAI_Provider::compatible
 */
final class Provider_Fixtures_Test extends Unit_Test_Case {

	/**
	 * The last request: url, headers, body (decoded).
	 *
	 * @var array<string, mixed>
	 */
	private array $sent = array();

	protected function set_up(): void {
		parent::set_up();
		Source::load(
			'includes/ai/interface-provider.php',
			'includes/ai/interface-streaming-provider.php',
			'includes/ai/class-prompt.php',
			'includes/ai/class-answer.php',
			'includes/ai/class-sse-parser.php',
			'includes/ai/class-stream-transport.php',
			'includes/ai/class-registry.php',
			'includes/ai/class-openai-provider.php',
			'includes/ai/class-google-provider.php'
		);
		Functions\when( 'untrailingslashit' )->alias( static fn( string $s ): string => rtrim( $s, '/\\' ) );
	}

	/**
	 * A fixture file.
	 *
	 * @param string $name File name.
	 */
	private static function fixture( string $name ): string {
		return (string) file_get_contents( dirname( __DIR__, 3 ) . '/fixtures/providers/' . $name ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Test fixture.
	}

	/**
	 * Answer wp_remote_post with a fixture.
	 *
	 * @param int    $status HTTP status.
	 * @param string $body   Body.
	 */
	private function post_answers( int $status, string $body ): void {
		$sent = &$this->sent;
		Functions\when( 'wp_remote_post' )->alias(
			static function ( string $url, array $args ) use ( $status, $body, &$sent ) {
				$sent = array(
					'url'     => $url,
					'headers' => $args['headers'],
					'body'    => json_decode( $args['body'], true ),
				);
				return array(
					'response' => array( 'code' => $status ),
					'body'     => $body,
				);
			}
		);
		Functions\when( 'wp_remote_retrieve_response_code' )->alias( static fn( $r ) => $r['response']['code'] );
		Functions\when( 'wp_remote_retrieve_body' )->alias( static fn( $r ) => $r['body'] );
	}

	/**
	 * A stream transport answering with a fixture in small pieces.
	 *
	 * @param string $raw SSE body.
	 */
	private function stream_answers( string $raw ): void {
		$sent = &$this->sent;
		Functions\when( 'apply_filters' )->alias(
			static function ( string $hook, $value ) use ( $raw, &$sent ) {
				if ( 'p21_flareo_stream_transport' !== $hook ) {
					return $value;
				}
				return static function ( $url, $headers, $body, $on_chunk ) use ( $raw, &$sent ) {
					$sent = array(
						'url'     => $url,
						'headers' => $headers,
						'body'    => json_decode( $body, true ),
					);
					foreach ( str_split( $raw, 11 ) as $piece ) {
						$on_chunk( $piece );
					}
					return array(
						'status'     => 200,
						'error_body' => '',
					);
				};
			}
		);
	}

	/**
	 * The turns of a test question.
	 *
	 * @return array<int, array{role: string, content: string}>
	 */
	private static function turns(): array {
		return array(
			array(
				'role'    => 'user',
				'content' => 'Snippets?',
			),
			array(
				'role'    => 'assistant',
				'content' => 'Which plan?',
			),
			array(
				'role'    => 'user',
				'content' => 'Pro.',
			),
		);
	}

	public function test_google_generate_content_text_usage_and_request(): void {
		$this->post_answers( 200, self::fixture( 'google-generate.json' ) );
		$answer = ( new Google_Provider( 'g-key-1234' ) )->answer( new Prompt( 'RULES', 'PAGE' ), self::turns(), array( 'model' => 'gemini-3.5-flash-lite' ) );
		$this->assertInstanceOf( Answer::class, $answer );
		$this->assertSame( 'Switch on Snippets under Features [1].', $answer->text, 'thought parts are dropped' );
		$this->assertSame(
			array(
				'input'       => 200,
				'cache_write' => 0,
				'cache_read'  => 4000,
				'output'      => 65,
			),
			$answer->usage,
			'thinking tokens bill as output'
		);
		$this->assertSame( Google_Provider::BASE . 'gemini-3.5-flash-lite:generateContent', $this->sent['url'] );
		$this->assertSame( 'g-key-1234', $this->sent['headers']['x-goog-api-key'] );
		$this->assertStringNotContainsString( 'g-key-1234', $this->sent['url'], 'the key is never in the URL' );
		$this->assertSame( array( 'RULES', 'PAGE' ), array_column( $this->sent['body']['systemInstruction']['parts'], 'text' ) );
		$this->assertSame( array( 'user', 'model', 'user' ), array_column( $this->sent['body']['contents'], 'role' ) );
		$this->assertSame( 900, $this->sent['body']['generationConfig']['maxOutputTokens'] );
		$this->assertSame( array( 'thinkingLevel' => 'MINIMAL' ), $this->sent['body']['generationConfig']['thinkingConfig'], 'D4: the lowest level the model allows' );
	}

	public function test_google_thinking_level_comes_from_the_registry_per_model(): void {
		foreach ( array(
			'gemini-3.8-flash'      => 'LOW',
			'gemini-4-carbon'       => 'LOW',
			'gemini-3.5-flash-lite' => 'MINIMAL',
		) as $model => $level ) {
			$this->post_answers( 200, self::fixture( 'google-generate.json' ) );
			( new Google_Provider( 'k' ) )->answer( new Prompt( 'R', 'P' ), self::turns(), array( 'model' => $model ) );
			$this->assertSame( $level, $this->sent['body']['generationConfig']['thinkingConfig']['thinkingLevel'], $model );
		}
		$this->post_answers( 200, self::fixture( 'google-generate.json' ) );
		( new Google_Provider( 'k' ) )->answer( new Prompt( 'R', 'P' ), self::turns(), array( 'model' => 'gemini-live-only-model' ) );
		$this->assertArrayNotHasKey( 'thinkingConfig', $this->sent['body']['generationConfig'], 'a model the registry does not know keeps Google\'s default' );
	}

	public function test_google_output_cap_never_passes_1200(): void {
		$this->post_answers( 200, self::fixture( 'google-generate.json' ) );
		( new Google_Provider( 'k' ) )->answer( new Prompt( 'R', 'P' ), self::turns(), array( 'max_tokens' => 5000 ) );
		$this->assertSame( 1200, $this->sent['body']['generationConfig']['maxOutputTokens'] );
	}

	public function test_google_stream_deltas_and_cumulative_usage(): void {
		$this->stream_answers( self::fixture( 'google-stream.sse' ) );
		$deltas = array();
		$answer = ( new Google_Provider( 'g-key' ) )->stream(
			new Prompt( 'R', 'P' ),
			self::turns(),
			array( 'model' => 'gemini-3.8-flash' ),
			static function ( string $t ) use ( &$deltas ): void {
				$deltas[] = $t;
			},
			static fn(): bool => false
		);
		$this->assertSame( array( 'Switch on ', 'Snippets under Features [1].' ), $deltas );
		$this->assertSame( 'Switch on Snippets under Features [1].', $answer->text );
		$this->assertSame( 24, $answer->usage['output'], 'the last usageMetadata counts' );
		$this->assertSame( Google_Provider::BASE . 'gemini-3.8-flash:streamGenerateContent?alt=sse', $this->sent['url'] );
	}

	public function test_google_safety_and_blocked_prompts_are_refusals(): void {
		foreach ( array( 'google-safety.json', 'google-blocked.json' ) as $file ) {
			$this->post_answers( 200, self::fixture( $file ) );
			$this->assertSame( 'ai_refused', ( new Google_Provider( 'k' ) )->answer( new Prompt( 'R', 'P' ), self::turns(), array() )->get_error_code(), $file );
		}
	}

	public function test_google_error_status_is_unavailable_with_the_status(): void {
		$this->post_answers( 400, self::fixture( 'google-error-400.json' ) );
		$error = ( new Google_Provider( 'bad' ) )->answer( new Prompt( 'R', 'P' ), self::turns(), array() );
		$this->assertSame( 'status_400', $error->get_error_data()['reason'] );
		$this->assertSame( 'no_key', ( new Google_Provider( '' ) )->answer( new Prompt( 'R', 'P' ), self::turns(), array() )->get_error_data()['reason'] );
	}

	public function test_a_mistral_profile_streams_without_stream_options_and_reads_usage_from_the_last_chunk(): void {
		$this->stream_answers( self::fixture( 'compatible-mistral-stream.sse' ) );
		$provider = OpenAI_Provider::compatible(
			array(
				'preset'   => 'mistral',
				'base_url' => 'https://api.mistral.ai/v1/',
				'model'    => 'mistral-small-latest',
			),
			'm-key'
		);
		$answer   = $provider->stream( new Prompt( 'R', 'P' ), self::turns(), array( 'model' => 'mistral-small-latest' ), static function (): void {}, static fn(): bool => false );
		$this->assertSame( 'compatible', $provider->id() );
		$this->assertSame( 'Switch on Snippets under Features.', $answer->text );
		$this->assertSame( 12, $answer->usage['output'] );
		$this->assertSame( 'https://api.mistral.ai/v1/chat/completions', $this->sent['url'] );
		$this->assertSame( 'Bearer m-key', $this->sent['headers']['authorization'] );
		$this->assertArrayNotHasKey( 'stream_options', $this->sent['body'], 'Mistral is not asked for stream_options' );
		$this->assertSame( 'system', $this->sent['body']['messages'][0]['role'] );
		$this->assertSame( 900, $this->sent['body']['max_tokens'] );
		$this->assertArrayNotHasKey( 'max_completion_tokens', $this->sent['body'] );
		$this->assertArrayNotHasKey( 'reasoning_effort', $this->sent['body'] );
	}

	public function test_an_openrouter_profile_asks_for_usage_and_skips_comments(): void {
		$this->stream_answers( self::fixture( 'compatible-openrouter-stream.sse' ) );
		$answer = OpenAI_Provider::compatible(
			array(
				'preset'   => 'openrouter',
				'base_url' => 'https://openrouter.ai/api/v1',
				'model'    => 'mistralai/mistral-small',
			),
			'or-key'
		)->stream( new Prompt( 'R', 'P' ), self::turns(), array( 'model' => 'mistralai/mistral-small' ), static function (): void {}, static fn(): bool => false );
		$this->assertSame( 'Switch on Snippets.', $answer->text );
		$this->assertSame( 2048, $answer->usage['cache_read'] );
		$this->assertSame( array( 'include_usage' => true ), $this->sent['body']['stream_options'] );
	}

	public function test_an_ollama_profile_needs_no_key_and_sends_no_auth_header(): void {
		$this->post_answers( 200, self::fixture( 'compatible-ollama-chat.json' ) );
		$answer = OpenAI_Provider::compatible(
			array(
				'preset'   => 'ollama',
				'base_url' => 'http://localhost:11434/v1',
				'model'    => 'llama3.3',
			),
			''
		)->answer( new Prompt( 'R', 'P' ), self::turns(), array( 'model' => 'llama3.3' ) );
		$this->assertSame( 'Switch on Snippets under Features.', $answer->text );
		$this->assertSame( 'http://localhost:11434/v1/chat/completions', $this->sent['url'] );
		$this->assertArrayNotHasKey( 'authorization', $this->sent['headers'] );
	}

	public function test_an_azure_profile_uses_the_deployment_url_and_an_api_key_header(): void {
		$this->post_answers( 200, self::fixture( 'compatible-ollama-chat.json' ) );
		OpenAI_Provider::compatible(
			array(
				'preset'      => 'azure',
				'base_url'    => 'https://acme.openai.azure.com',
				'deployment'  => 'chat-prod',
				'api_version' => '2024-10-21',
			),
			'az-key'
		)->answer( new Prompt( 'R', 'P' ), self::turns(), array( 'model' => 'gpt-x' ) );
		$this->assertSame( 'https://acme.openai.azure.com/openai/deployments/chat-prod/chat/completions?api-version=2024-10-21', $this->sent['url'] );
		$this->assertSame( 'az-key', $this->sent['headers']['api-key'] );
		$this->assertArrayNotHasKey( 'authorization', $this->sent['headers'] );
	}

	public function test_a_hosted_profile_without_a_key_is_no_key(): void {
		$called = false;
		Functions\when( 'wp_remote_post' )->alias(
			static function () use ( &$called ) {
				$called = true;
			}
		);
		$error = OpenAI_Provider::compatible(
			array(
				'preset'   => 'xai',
				'base_url' => 'https://api.x.ai/v1',
				'model'    => 'grok',
			),
			''
		)->answer( new Prompt( 'R', 'P' ), self::turns(), array() );
		$this->assertSame( 'no_key', $error->get_error_data()['reason'] );
		$this->assertFalse( $called, 'nothing is sent' );
	}
}
