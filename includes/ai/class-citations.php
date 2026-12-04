<?php
/**
 * Citations (W7): `[n]` markers in an answer, checked against the request's numbering. Pure.
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\AI;

defined( 'ABSPATH' ) || exit;

/**
 * Every citable item in the prompt has a number `n` (contract §1.4.1, C1): knowledge entries first
 * (stable, they sit in the cached prompt prefix), then docs. The model cites with `[n]`, `[n][m]` or
 * `[n, m]`. A number that is not in the map is removed; the rest stay in the text for the widget
 * to turn into chips. Markers inside code (inline or fenced) and link texts like `[3](url)` are
 * left alone.
 */
final class Citations {

	/** Most items in the `sources` event. */
	public const MAX_SOURCES = 8;

	/** `[1]`, `[1, 2]`, `[1,2,3]` not followed by `(` (a Markdown link). */
	private const PATTERN = '/\[(\d{1,4}(?:\s*,\s*\d{1,4}){0,9})\](?!\()/';

	/**
	 * Check the markers of a text.
	 *
	 * @param string                                                                         $text Answer text.
	 * @param array<int, array{n: int, title: string, url: string, kind?: string, id?: int}> $map  Items by n.
	 * @return array{text: string, cited: list<array{n: int, title: string, url: string}>, kb: list<int>}
	 */
	public static function apply( string $text, array $map ): array {
		$cited = array();
		$kb    = array();
		$parts = preg_split( '/(```.*?```|`[^`\n]*`)/s', $text, -1, PREG_SPLIT_DELIM_CAPTURE );
		$out   = '';
		foreach ( false === $parts ? array( $text ) : $parts as $i => $part ) {
			if ( 1 === $i % 2 ) {
				$out .= $part; // Code: untouched.
				continue;
			}
			$out .= (string) preg_replace_callback(
				self::PATTERN,
				static function ( array $m ) use ( $map, &$cited, &$kb ): string {
					$keep = array();
					$nums = preg_split( '/\s*,\s*/', $m[1] );
					foreach ( array_map( 'intval', is_array( $nums ) ? $nums : array() ) as $n ) {
						if ( ! isset( $map[ $n ] ) ) {
							continue;
						}
						$keep[] = $n;
						if ( ! isset( $cited[ $n ] ) ) {
							$cited[ $n ] = array(
								'n'     => $n,
								'title' => (string) $map[ $n ]['title'],
								'url'   => (string) $map[ $n ]['url'],
							);
							if ( 'knowledge' === ( $map[ $n ]['kind'] ?? '' ) && ! empty( $map[ $n ]['id'] ) ) {
								$kb[] = (int) $map[ $n ]['id'];
							}
						}
					}
					return $keep ? '[' . implode( '][', $keep ) . ']' : '';
				},
				$part
			);
		}
		// A removed marker can leave a space before punctuation.
		$out = (string) preg_replace( '/[ \t]+([.,;:!?])/', '$1', $out );
		return array(
			'text'  => $out,
			'cited' => array_values( $cited ),
			'kb'    => array_values( array_unique( $kb ) ),
		);
	}

	/**
	 * Strip every marker (for a text shown without chips, such as an email transcript).
	 *
	 * @param string $text Text.
	 */
	public static function strip( string $text ): string {
		return (string) preg_replace( '/[ \t]+([.,;:!?])/', '$1', (string) preg_replace( self::PATTERN, '', $text ) );
	}

	/**
	 * The `sources` items: up to 8, in the order given.
	 *
	 * @param list<array{n: int, title: string, url: string}> $ranked Items, best first.
	 * @return list<array{n: int, title: string, url: string}>
	 */
	public static function sources( array $ranked ): array {
		$out = array();
		foreach ( $ranked as $item ) {
			$out[] = array(
				'n'     => (int) $item['n'],
				'title' => (string) $item['title'],
				'url'   => (string) $item['url'],
			);
			if ( count( $out ) >= self::MAX_SOURCES ) {
				break;
			}
		}
		return $out;
	}
}
