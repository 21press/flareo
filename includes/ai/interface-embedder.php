<?php
/**
 * Embedder interface (W3).
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\AI;

defined( 'ABSPATH' ) || exit;

/**
 * Turns texts into vectors. 512 dimensions where the model supports it.
 */
interface Embedder {

	/**
	 * Provider id (openai, google, compatible, mock).
	 */
	public function provider(): string;

	/**
	 * Model id, as stored with each vector.
	 */
	public function embed_model(): string;

	/**
	 * Dimensions of the vectors.
	 */
	public function dims(): int;

	/**
	 * Embed texts.
	 *
	 * @param string[] $texts Texts.
	 * @param string   $kind  document|query.
	 * @return array{vectors: list<list<float>>, usage: array<string, int>}|\WP_Error
	 */
	public function embed( array $texts, string $kind );
}
