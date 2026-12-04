<?php
/**
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Unit;

use P21\Flareo\Config;
use P21\Flareo\Tests\Support\Unit_Test_Case;

/**
 * wp-config constants: P21_FLAREO_* only. Sigma's SIGMA_* and Delta Assistant's DELTA_ASSISTANT_*
 * names are not read (Flareo AI is a fresh install base).
 *
 * @covers \P21\Flareo\Config
 */
final class Config_Test extends Unit_Test_Case {

	public function test_only_the_p21_flareo_name_is_read(): void {
		if ( ! defined( 'P21_FLAREO_UNIT_ONLY_A' ) ) {
			define( 'P21_FLAREO_UNIT_ONLY_A', 'new' );
			define( 'SIGMA_UNIT_ONLY_B', 'sigma name' );
			define( 'DELTA_ASSISTANT_UNIT_ONLY_B', 'delta name' );
		}
		$this->assertSame( 'new', Config::string( 'UNIT_ONLY_A' ) );
		$this->assertSame( 'P21_FLAREO_UNIT_ONLY_A', Config::name( 'UNIT_ONLY_A' ) );
		$this->assertTrue( Config::has( 'UNIT_ONLY_A' ) );
		$this->assertFalse( Config::has( 'UNIT_ONLY_B' ), 'old names are not read' );
		$this->assertNull( Config::get( 'UNIT_ONLY_B' ) );
		$this->assertSame( 'P21_FLAREO_UNIT_ONLY_B', Config::name( 'UNIT_ONLY_B' ) );
		$this->assertFalse( Config::has( 'UNIT_ONLY_NONE' ) );
		$this->assertNull( Config::get( 'UNIT_ONLY_NONE' ) );
		$this->assertSame( '', Config::string( 'UNIT_ONLY_NONE' ) );
	}
}
