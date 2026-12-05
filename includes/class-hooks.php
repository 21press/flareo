<?php
/**
 * Filter names: `p21_flareo_*`.
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo;

defined( 'ABSPATH' ) || exit;

/**
 * One call per filter, by its short name, so every filter carries the plugin's prefix.
 */
final class Hooks {

	/** The prefix of the filter names. */
	public const PREFIX = 'p21_flareo_';

	/**
	 * Apply a filter by its short name, e.g. 'client_ip' for `p21_flareo_client_ip`.
	 *
	 * @param string $name  Short name.
	 * @param mixed  $value Value to filter.
	 * @param mixed  ...$args More arguments.
	 * @return mixed
	 */
	public static function filter( string $name, $value, ...$args ) {
		return apply_filters( self::PREFIX . $name, $value, ...$args ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound -- Prefixed above.
	}
}
