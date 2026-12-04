<?php
/**
 * The visitor's IP behind Cloudflare (§10, plan v1.4).
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Security;

defined( 'ABSPATH' ) || exit;

/**
 * CF-Connecting-IP is trusted only when the request itself comes from a Cloudflare edge address, so
 * a visitor who reaches the origin directly cannot pick their own IP. The ranges ship with the
 * plugin and are refreshed for each release (`npm run cloudflare-ips`); the plugin never downloads them.
 */
final class Cloudflare {

	/** When BUNDLED was read from Cloudflare's published lists (scripts/cloudflare-ips.mjs writes both). */
	public const BUNDLED_AT = '2026-11-20';

	/** Cloudflare's published edge ranges, IPv4 then IPv6. */
	public const BUNDLED = array(
		'173.245.48.0/20',
		'103.21.244.0/22',
		'103.22.200.0/22',
		'103.31.4.0/22',
		'141.101.64.0/18',
		'108.162.192.0/18',
		'190.93.240.0/20',
		'188.114.96.0/20',
		'197.234.240.0/22',
		'198.41.128.0/17',
		'162.158.0.0/15',
		'104.16.0.0/13',
		'104.24.0.0/14',
		'172.64.0.0/13',
		'131.0.72.0/22',
		'2400:cb00::/32',
		'2606:4700::/32',
		'2803:f800::/32',
		'2405:b500::/32',
		'2405:8100::/32',
		'2a06:98c0::/29',
		'2c0f:f248::/32',
	);

	/**
	 * The client IP for a request. Pure: the unit layer tests it.
	 *
	 * @param string   $remote_addr REMOTE_ADDR.
	 * @param string   $header      CF-Connecting-IP, or ''.
	 * @param string   $source      auto|cloudflare|remote_addr (the ip_source setting; auto and
	 *                              cloudflare both trust the header only from Cloudflare's ranges).
	 * @param string[] $ranges      Cloudflare CIDR ranges.
	 */
	public static function client_ip( string $remote_addr, string $header, string $source, array $ranges ): string {
		if ( 'remote_addr' === $source ) {
			return $remote_addr;
		}
		$header = trim( $header );
		if ( '' === $header || false === filter_var( $header, FILTER_VALIDATE_IP ) ) {
			return $remote_addr;
		}
		return self::in_ranges( $remote_addr, $ranges ) ? $header : $remote_addr;
	}

	/**
	 * Whether an IP (v4 or v6) is inside one of the CIDR ranges.
	 *
	 * @param string   $ip     IP.
	 * @param string[] $ranges CIDR ranges.
	 */
	public static function in_ranges( string $ip, array $ranges ): bool {
		$bin = @inet_pton( $ip ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- An invalid address is simply not in a range.
		if ( false === $bin ) {
			return false;
		}
		foreach ( $ranges as $cidr ) {
			$parts = explode( '/', (string) $cidr, 2 );
			if ( 2 !== count( $parts ) ) {
				continue;
			}
			$net = @inet_pton( $parts[0] ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- See above.
			$len = (int) $parts[1];
			if ( false === $net || strlen( $net ) !== strlen( $bin ) || $len < 0 || $len > strlen( $bin ) * 8 ) {
				continue;
			}
			$bytes = intdiv( $len, 8 );
			$bits  = $len % 8;
			if ( substr( $bin, 0, $bytes ) !== substr( $net, 0, $bytes ) ) {
				continue;
			}
			if ( 0 === $bits ) {
				return true;
			}
			$mask = ( 0xff << ( 8 - $bits ) ) & 0xff;
			if ( ( ord( $bin[ $bytes ] ) & $mask ) === ( ord( $net[ $bytes ] ) & $mask ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * The ranges in use: the bundled list.
	 *
	 * @return string[]
	 */
	public static function ranges(): array {
		return self::BUNDLED;
	}

	/** Option: when a request last came from a Cloudflare edge while ip_source is remote_addr. */
	public const SEEN_OPTION = 'p21_flareo_cf_seen';

	/**
	 * Note that a request came from Cloudflare while ip_source is `remote_addr` (§10b warning). At
	 * most one write a day.
	 *
	 * @param string $remote_addr REMOTE_ADDR.
	 */
	public static function note_edge( string $remote_addr ): void {
		if ( '' === $remote_addr || ! self::in_ranges( $remote_addr, self::ranges() ) ) {
			return;
		}
		if ( time() - (int) get_option( self::SEEN_OPTION, 0 ) > DAY_IN_SECONDS ) {
			update_option( self::SEEN_OPTION, time(), false );
		}
	}

	/**
	 * Whether requests seem to arrive through Cloudflare: one did in the last 30 days, or the current
	 * (admin) request does.
	 */
	public static function behind(): bool {
		$remote = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( (string) $_SERVER['REMOTE_ADDR'] ) ) : '';
		return time() - (int) get_option( self::SEEN_OPTION, 0 ) < 30 * DAY_IN_SECONDS || ( '' !== $remote && self::in_ranges( $remote, self::ranges() ) );
	}

	/**
	 * The bundled ranges, for Settings, and whether requests arrive through Cloudflare.
	 *
	 * @return array{count: int, fetched_at: string, behind: bool}
	 */
	public static function status(): array {
		return array(
			'count'      => count( self::BUNDLED ),
			'fetched_at' => self::BUNDLED_AT,
			'behind'     => self::behind(),
		);
	}
}
