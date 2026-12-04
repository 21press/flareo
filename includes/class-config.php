<?php
/**
 * Constants from wp-config.php: `P21_FLAREO_*`.
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo;

defined( 'ABSPATH' ) || exit;

/**
 * Reads optional constants such as P21_FLAREO_ANTHROPIC_KEY.
 */
final class Config {

	/**
	 * Whether a constant is set.
	 *
	 * @param string $name Name without prefix, e.g. 'ANTHROPIC_KEY'.
	 */
	public static function has( string $name ): bool {
		return defined( 'P21_FLAREO_' . $name );
	}

	/**
	 * A constant's value, or null when it is not defined.
	 *
	 * @param string $name Name without prefix.
	 * @return mixed
	 */
	public static function get( string $name ) {
		if ( defined( 'P21_FLAREO_' . $name ) ) {
			return constant( 'P21_FLAREO_' . $name );
		}
		return null;
	}

	/**
	 * A constant as a string ('' when unset).
	 *
	 * @param string $name Name without prefix.
	 */
	public static function string( string $name ): string {
		$value = self::get( $name );
		return is_scalar( $value ) ? (string) $value : '';
	}

	/**
	 * The full constant name (for messages), e.g. 'P21_FLAREO_ANTHROPIC_KEY'.
	 *
	 * @param string $name Name without prefix.
	 */
	public static function name( string $name ): string {
		return 'P21_FLAREO_' . $name;
	}
}
