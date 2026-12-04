<?php
/**
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Unit;

use P21\Flareo\Knowledge\Vectors;
use P21\Flareo\Tests\Support\Source;
use P21\Flareo\Tests\Support\Unit_Test_Case;

/**
 * Vector storage and ranking helpers (W3).
 *
 * @covers \P21\Flareo\Knowledge\Vectors
 */
final class Vectors_Test extends Unit_Test_Case {

	protected function set_up(): void {
		parent::set_up();
		Source::load( 'includes/knowledge/class-vectors.php' );
	}

	public function test_a_vector_round_trips_as_float32_in_4_bytes_per_dimension(): void {
		$vec   = array( 0.5, -0.25, 0.125, 1.0 );
		$bytes = Vectors::pack( $vec );
		$this->assertSame( 16, strlen( $bytes ) );
		$this->assertSame( $vec, Vectors::unpack( $bytes ) );
		$this->assertSame( 2048, strlen( Vectors::pack( array_fill( 0, 512, 0.1 ) ) ), '512 dims = 2 KB' );
		$this->assertSame( array(), Vectors::unpack( 'abc' ), 'a broken blob is no vector' );
	}

	public function test_normalised_vectors_make_the_dot_product_the_cosine(): void {
		$a = Vectors::normalize( array( 3.0, 4.0 ) );
		$this->assertEqualsWithDelta( 1.0, Vectors::dot( $a, $a ), 1e-9 );
		$this->assertEqualsWithDelta( 0.6, $a[0], 1e-9 );
		$this->assertSame( array( 0.0, 0.0 ), Vectors::normalize( array( 0.0, 0.0 ) ), 'zero stays zero' );
		$this->assertSame( 0.0, Vectors::dot( array( 1.0 ), array( 1.0, 2.0 ) ), 'other dimensions never score' );
	}

	public function test_the_running_top_k_keeps_only_the_best_k(): void {
		$heap = new \SplPriorityQueue();
		foreach ( array( 1 => 0.1, 2 => 0.9, 3 => 0.5, 4 => 0.7, 5 => 0.2, 6 => 0.95 ) as $id => $score ) {
			Vectors::keep_top( $heap, $id, $score, 3 );
			$this->assertLessThanOrEqual( 3, $heap->count(), 'memory stays at k entries' );
		}
		$this->assertSame( array( 6, 2, 4 ), array_keys( Vectors::drain( $heap ) ) );
	}

	public function test_reciprocal_rank_fusion_rewards_items_in_both_lists(): void {
		$keyword  = array( 10 => 9.0, 11 => 5.0, 12 => 1.0 );
		$semantic = array( 12 => 0.9, 13 => 0.8, 10 => 0.1 );
		$fused    = Vectors::rrf( array( $keyword, $semantic ) );
		$this->assertSame( array( 10, 12, 11, 13 ), array_keys( $fused ) );
		$this->assertEqualsWithDelta( 1 / 61 + 1 / 63, $fused[10], 1e-12 );
	}
}
