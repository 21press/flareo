<?php
/**
 * Nightly real-key smoke test (W4): one capped request per provider whose key is in the
 * environment, through the plugin's own adapters (non-streaming and streaming), outside WordPress.
 *
 *   ANTHROPIC_API_KEY=… OPENAI_API_KEY=… GEMINI_API_KEY=… php scripts/provider-smoke.php
 *
 * Optional: COMPATIBLE_BASE_URL, COMPATIBLE_MODEL, COMPATIBLE_PRESET, COMPATIBLE_API_KEY.
 *
 * The cap: 16 output tokens per request, two requests per provider (one plain, one streamed), and
 * the CI job runs once a night. With no key at all it prints "skipped" and exits 0. Keys are read
 * from the environment only and never printed. Exit 1 when any provider fails.
 *
 * Not shipped (scripts/ is in .distignore).
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

// phpcs:disable WordPress.WP.AlternativeFunctions, WordPress.PHP.DiscouragedPHPFunctions, WordPress.Security.EscapeOutput, WordPress.NamingConventions.PrefixAllGlobals, Universal.Files.SeparateFunctionsFromOO -- A CLI script with minimal WordPress stand-ins; it never runs inside WordPress.

namespace {
	define( 'ABSPATH', sys_get_temp_dir() . '/flareo-smoke/' ); // Only for the CA bundle path below.
	define( 'WPINC', 'wp-includes' );
	define( 'P21_FLAREO_SMOKE_CA', getenv( 'SSL_CERT_FILE' ) ?: '' );

	/** Minimal WP_Error. */
	class WP_Error {
		/**
		 * Constructor.
		 *
		 * @param string $code    Code.
		 * @param string $message Message.
		 * @param mixed  $data    Data.
		 */
		public function __construct( public string $code = '', public string $message = '', public $data = null ) {}
		/** Code. */
		public function get_error_code(): string {
			return $this->code;
		}
		/** Message. */
		public function get_error_message(): string {
			return $this->message;
		}
		/** Data. */
		public function get_error_data() {
			return $this->data;
		}
	}
	function __( $text ) {
		return $text;
	}
	function apply_filters( $hook, $value ) {
		if ( 'p21_flareo_stream_transport' === $hook ) {
			return array( \P21\Flareo\AI\Stream_Transport::class, 'post' );
		}
		return $value;
	}
	function is_wp_error( $thing ) {
		return $thing instanceof WP_Error;
	}
	function wp_json_encode( $value, $flags = 0 ) {
		return json_encode( $value, $flags );
	}
	function untrailingslashit( $s ) {
		return rtrim( (string) $s, '/\\' );
	}
	function wp_remote_post( $url, $args ) {
		$ch      = curl_init( $url );
		$headers = array();
		foreach ( (array) $args['headers'] as $k => $v ) {
			$headers[] = $k . ': ' . $v;
		}
		curl_setopt_array(
			$ch,
			array(
				CURLOPT_POST           => true,
				CURLOPT_POSTFIELDS     => $args['body'],
				CURLOPT_HTTPHEADER     => $headers,
				CURLOPT_RETURNTRANSFER => true,
				CURLOPT_TIMEOUT        => 45,
			)
		);
		$body = curl_exec( $ch );
		$code = (int) curl_getinfo( $ch, CURLINFO_RESPONSE_CODE );
		curl_close( $ch );
		if ( false === $body ) {
			return new WP_Error( 'http_request_failed', 'curl' );
		}
		return array(
			'response' => array( 'code' => $code ),
			'body'     => $body,
		);
	}
	function wp_remote_retrieve_response_code( $r ) {
		return $r['response']['code'];
	}
	function wp_remote_retrieve_body( $r ) {
		return $r['body'];
	}

	$root = dirname( __DIR__ );
	require $root . '/includes/class-hooks.php';
	foreach ( array( 'interface-provider', 'interface-streaming-provider', 'class-prompt', 'class-answer', 'class-sse-parser', 'class-stream-transport', 'class-registry', 'class-anthropic-provider', 'class-openai-provider', 'class-google-provider' ) as $file ) {
		require $root . '/includes/ai/' . $file . '.php';
	}
}

namespace P21\Flareo\Smoke {

	use P21\Flareo\AI\Anthropic_Provider;
	use P21\Flareo\AI\Answer;
	use P21\Flareo\AI\Google_Provider;
	use P21\Flareo\AI\OpenAI_Provider;
	use P21\Flareo\AI\Prompt;

	// The system CA bundle stands in for WordPress's (Stream_Transport reads ABSPATH . WPINC).
	if ( ! is_dir( ABSPATH . WPINC . '/certificates' ) ) {
		$bundle = '' !== P21_FLAREO_SMOKE_CA ? P21_FLAREO_SMOKE_CA : '/etc/ssl/certs/ca-certificates.crt';
		@mkdir( ABSPATH . WPINC . '/certificates', 0700, true ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
		@copy( $bundle, ABSPATH . WPINC . '/certificates/ca-bundle.crt' ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
	}

	$targets = array();
	if ( getenv( 'ANTHROPIC_API_KEY' ) ) {
		$targets['anthropic'] = array( new Anthropic_Provider( (string) getenv( 'ANTHROPIC_API_KEY' ) ), 'claude-haiku-5-5' );
	}
	if ( getenv( 'OPENAI_API_KEY' ) ) {
		$targets['openai'] = array( new OpenAI_Provider( (string) getenv( 'OPENAI_API_KEY' ) ), 'gpt-6-luna' );
	}
	if ( getenv( 'GEMINI_API_KEY' ) ) {
		$targets['google'] = array( new Google_Provider( (string) getenv( 'GEMINI_API_KEY' ) ), 'gemini-3.5-flash-lite' );
	}
	if ( getenv( 'COMPATIBLE_BASE_URL' ) && getenv( 'COMPATIBLE_MODEL' ) ) {
		$targets['compatible'] = array(
			OpenAI_Provider::compatible(
				array(
					'preset'   => (string) ( getenv( 'COMPATIBLE_PRESET' ) ?: 'custom' ),
					'base_url' => (string) getenv( 'COMPATIBLE_BASE_URL' ),
					'model'    => (string) getenv( 'COMPATIBLE_MODEL' ),
				),
				(string) getenv( 'COMPATIBLE_API_KEY' )
			),
			(string) getenv( 'COMPATIBLE_MODEL' ),
		);
	}
	if ( ! $targets ) {
		echo "skipped: no provider keys in the environment\n";
		exit( 0 );
	}

	$failed = 0;
	$prompt = new Prompt( 'This is a connection test. Reply with the single word OK.', '' );
	$turns  = array(
		array(
			'role'    => 'user',
			'content' => 'Connection test: reply OK.',
		),
	);
	foreach ( $targets as $id => [ $provider, $model ] ) {
		$options = array(
			'model'      => $model,
			'max_tokens' => 16,
		);
		foreach ( array( 'answer', 'stream' ) as $how ) {
			$started = microtime( true );
			$result  = 'answer' === $how
				? $provider->answer( $prompt, $turns, $options )
				: $provider->stream( $prompt, $turns, $options, static function (): void {}, static fn(): bool => false );
			$ms      = (int) round( ( microtime( true ) - $started ) * 1000 );
			if ( $result instanceof Answer ) {
				printf( "ok    %-10s %-6s %5d ms  model=%s usage=%s\n", $id, $how, $ms, $result->model, json_encode( $result->usage ) );
				continue;
			}
			$reason = (string) ( $result->get_error_data()['reason'] ?? $result->get_error_code() );
			// 16 tokens spent thinking, or a refusal of the test prompt, still prove the key and the endpoint.
			$soft = in_array( $reason, array( 'length', 'empty' ), true ) || 'ai_refused' === $result->get_error_code();
			printf( "%s %-10s %-6s %5d ms  %s\n", $soft ? 'ok   ' : 'FAIL ', $id, $how, $ms, $reason );
			$failed += $soft ? 0 : 1;
		}
	}
	exit( $failed > 0 ? 1 : 0 );
}
