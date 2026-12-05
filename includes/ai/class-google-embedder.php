<?php
/**
 * Google Gemini embeddings (W3).
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\AI;

defined( 'ABSPATH' ) || exit;

/**
 * Google Gemini `batchEmbedContents`, 512 dims (`outputDimensionality`).
 */
final class Google_Embedder implements Embedder {

	public const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/';

	/**
	 * Create the embedder.
	 *
	 * @param string $api_key Key; never logged or returned.
	 * @param string $model   Model.
	 * @param int    $dims    Dimensions.
	 */
	public function __construct(
		private readonly string $api_key,
		private readonly string $model,
		private readonly int $dims
	) {}

	/**
	 * Provider id.
	 */
	public function provider(): string {
		return 'google';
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
	 * Embed texts. Google reports no token usage here: it is estimated from the length.
	 *
	 * @param string[] $texts Texts.
	 * @param string   $kind  document|query.
	 * @return array{vectors: list<list<float>>, usage: array<string, int>}|\WP_Error
	 */
	public function embed( array $texts, string $kind ) {
		$requests = array();
		foreach ( $texts as $text ) {
			$requests[] = array(
				'model'                => 'models/' . $this->model,
				'content'              => array( 'parts' => array( array( 'text' => $text ) ) ),
				'taskType'             => 'query' === $kind ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT',
				'outputDimensionality' => $this->dims,
			);
		}
		$response = wp_remote_post(
			self::ENDPOINT . rawurlencode( $this->model ) . ':batchEmbedContents',
			array(
				'timeout'     => 30,
				'redirection' => 0, // Audit M2: never replay the key to another host.
				'headers'     => array(
					'content-type'   => 'application/json',
					'x-goog-api-key' => $this->api_key,
				),
				'body'        => (string) wp_json_encode( array( 'requests' => $requests ) ),
			)
		);
		if ( is_wp_error( $response ) ) {
			return Embeddings::fail( 'http_error' );
		}
		$code = (int) wp_remote_retrieve_response_code( $response );
		$data = json_decode( (string) wp_remote_retrieve_body( $response ), true );
		if ( 200 !== $code || ! is_array( $data ) || ! isset( $data['embeddings'] ) || ! is_array( $data['embeddings'] ) ) {
			return Embeddings::fail( 'status_' . $code );
		}
		$vectors = array_map( static fn( $e ): array => array_map( 'floatval', (array) ( $e['values'] ?? array() ) ), array_values( $data['embeddings'] ) );
		if ( count( $vectors ) !== count( $texts ) ) {
			return Embeddings::fail( 'count_mismatch' );
		}
		return array(
			'vectors' => $vectors,
			'usage'   => array( 'input' => (int) ceil( strlen( implode( '', $texts ) ) / 4 ) ),
		);
	}
}
