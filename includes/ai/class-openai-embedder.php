<?php
/**
 * OpenAI and OpenAI-compatible embeddings (W3, W4).
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\AI;

defined( 'ABSPATH' ) || exit;

/**
 * OpenAI `/v1/embeddings`, and any OpenAI-compatible endpoint (W4 profiles).
 */
final class OpenAI_Embedder implements Embedder {

	/**
	 * Create the embedder.
	 *
	 * @param string $api_key  Key; never logged or returned ('' for keyless local servers).
	 * @param string $model    Model.
	 * @param int    $dims     Dimensions (sent for text-embedding-3 models only).
	 * @param string $base_url API base, without a trailing slash.
	 * @param string $provider Provider id.
	 */
	public function __construct(
		private readonly string $api_key,
		private readonly string $model,
		private readonly int $dims,
		private readonly string $base_url = 'https://api.openai.com/v1',
		private readonly string $provider = 'openai'
	) {}

	/**
	 * Provider id.
	 */
	public function provider(): string {
		return $this->provider;
	}

	/**
	 * Model id.
	 */
	public function embed_model(): string {
		return $this->model;
	}

	/**
	 * Dimensions.
	 */
	public function dims(): int {
		return $this->dims;
	}

	/**
	 * Embed texts.
	 *
	 * @param string[] $texts Texts.
	 * @param string   $kind  document|query (unused: one model for both).
	 * @return array{vectors: list<list<float>>, usage: array<string, int>}|\WP_Error
	 */
	public function embed( array $texts, string $kind ) {
		$body = array(
			'model' => $this->model,
			'input' => array_values( $texts ),
		);
		if ( str_starts_with( $this->model, 'text-embedding-3' ) ) {
			$body['dimensions'] = $this->dims;
		}
		$headers = array( 'content-type' => 'application/json' );
		if ( '' !== $this->api_key ) {
			$headers['authorization'] = 'Bearer ' . $this->api_key;
		}
		$response = wp_remote_post(
			rtrim( $this->base_url, '/' ) . '/embeddings',
			array(
				'timeout'     => 30,
				'redirection' => 0, // Audit M2: never replay the key to another host.
				'headers'     => $headers,
				'body'        => (string) wp_json_encode( $body ),
			)
		);
		if ( is_wp_error( $response ) ) {
			return Embeddings::fail( 'http_error' );
		}
		$code = (int) wp_remote_retrieve_response_code( $response );
		$data = json_decode( (string) wp_remote_retrieve_body( $response ), true );
		if ( 200 !== $code || ! is_array( $data ) || ! isset( $data['data'] ) || ! is_array( $data['data'] ) ) {
			return Embeddings::fail( 'status_' . $code );
		}
		$vectors = array();
		foreach ( $data['data'] as $i => $item ) {
			$vectors[ (int) ( $item['index'] ?? $i ) ] = array_map( 'floatval', (array) ( $item['embedding'] ?? array() ) );
		}
		ksort( $vectors );
		$vectors = array_values( $vectors );
		if ( count( $vectors ) !== count( $texts ) ) {
			return Embeddings::fail( 'count_mismatch' );
		}
		return array(
			'vectors' => $vectors,
			'usage'   => array( 'input' => (int) ( $data['usage']['prompt_tokens'] ?? $data['usage']['total_tokens'] ?? 0 ) ),
		);
	}
}
