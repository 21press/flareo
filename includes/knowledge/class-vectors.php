<?php
/**
 * Vector helpers (W3): pack, unpack, normalise, score, running top-k. Pure.
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Knowledge;

defined( 'ABSPATH' ) || exit;

/**
 * Vectors are stored as float32 little-endian (`g*`), L2-normalised, so cosine similarity is a dot
 * product. 512 dims = 2 KB per chunk.
 */
final class Vectors {

	/**
	 * Float list → bytes.
	 *
	 * @param float[] $vec Vector.
	 */
	public static function pack( array $vec ): string {
		return pack( 'g*', ...array_map( 'floatval', $vec ) );
	}

	/**
	 * Bytes → float list ([] when the length is not a multiple of 4).
	 *
	 * @param string $bytes Packed vector.
	 * @return list<float>
	 */
	public static function unpack( string $bytes ): array {
		if ( '' === $bytes || 0 !== strlen( $bytes ) % 4 ) {
			return array();
		}
		$out = unpack( 'g*', $bytes );
		return false === $out ? array() : array_values( $out );
	}

	/**
	 * Scale to length 1 (a zero vector stays zero).
	 *
	 * @param float[] $vec Vector.
	 * @return list<float>
	 */
	public static function normalize( array $vec ): array {
		$sum = 0.0;
		foreach ( $vec as $x ) {
			$sum += $x * $x;
		}
		if ( $sum <= 0.0 ) {
			return array_values( $vec );
		}
		$len = sqrt( $sum );
		return array_map( static fn( $x ): float => (float) $x / $len, array_values( $vec ) );
	}

	/**
	 * Dot product of two vectors of the same length (0 when they differ).
	 *
	 * @param float[] $a Vector.
	 * @param float[] $b Vector.
	 */
	public static function dot( array $a, array $b ): float {
		$n = count( $a );
		if ( count( $b ) !== $n ) {
			return 0.0;
		}
		$sum = 0.0;
		for ( $i = 0; $i < $n; $i++ ) {
			$sum += $a[ $i ] * $b[ $i ];
		}
		return $sum;
	}

	/**
	 * Add a scored id to a running top-k (kept as a min-heap, so memory stays at k entries).
	 *
	 * @param \SplPriorityQueue $heap  Min-heap by score (priority is the negated score).
	 * @param int               $id    Chunk id.
	 * @param float             $score Score.
	 * @param int               $k     Size.
	 */
	public static function keep_top( \SplPriorityQueue $heap, int $id, float $score, int $k ): void {
		if ( $heap->count() < $k ) {
			$heap->insert( $id, array( -$score, $id ) );
			return;
		}
		$heap->setExtractFlags( \SplPriorityQueue::EXTR_PRIORITY );
		$worst = $heap->top();
		$heap->setExtractFlags( \SplPriorityQueue::EXTR_DATA );
		if ( $score > -$worst[0] ) {
			$heap->extract();
			$heap->insert( $id, array( -$score, $id ) );
		}
	}

	/**
	 * The heap's entries as score by id, best first.
	 *
	 * @param \SplPriorityQueue $heap Heap from keep_top().
	 * @return array<int, float>
	 */
	public static function drain( \SplPriorityQueue $heap ): array {
		$heap->setExtractFlags( \SplPriorityQueue::EXTR_BOTH );
		$out = array();
		while ( ! $heap->isEmpty() ) {
			$item                       = $heap->extract();
			$out[ (int) $item['data'] ] = -$item['priority'][0];
		}
		arsort( $out );
		return $out;
	}

	/**
	 * Reciprocal rank fusion of ranked lists (k = 60): each list adds 1 / (k + rank).
	 *
	 * @param list<array<int, float>> $lists Score by id, best first.
	 * @param int                     $k     RRF constant.
	 * @return array<int, float> Fused score by id, best first.
	 */
	public static function rrf( array $lists, int $k = 60 ): array {
		$out = array();
		foreach ( $lists as $list ) {
			$rank = 0;
			foreach ( array_keys( $list ) as $id ) {
				++$rank;
				$out[ $id ] = ( $out[ $id ] ?? 0.0 ) + 1.0 / ( $k + $rank );
			}
		}
		// Stable: equal scores keep the lower id first.
		uksort(
			$out,
			static fn( int $a, int $b ): int => array( $out[ $b ], $a ) <=> array( $out[ $a ], $b )
		);
		return $out;
	}
}
