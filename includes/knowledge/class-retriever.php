<?php
/**
 * Chunking and text terms (§7.4), the doc map.
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Knowledge;

defined( 'ABSPATH' ) || exit;

/**
 * Each doc is split at `##` headings; a chunk over 1,500 tokens is split again at `###`, then at
 * paragraphs (code fences stay whole). The chunks go to the index table (W1); ranking is in Search.
 *
 * Everything here is pure: the unit layer tests it.
 */
final class Retriever {

	/** Largest chunk before it is split again (§7.4). */
	public const MAX_CHUNK_TOKENS = 1500;

	/** Words that carry no topic. */
	private const STOP = array( 'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'can', 'could', 'do', 'does', 'for', 'from', 'get', 'has', 'have', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'me', 'my', 'no', 'not', 'of', 'on', 'or', 'our', 'so', 'than', 'that', 'the', 'their', 'them', 'then', 'there', 'these', 'this', 'to', 'up', 'us', 'was', 'we', 'what', 'when', 'where', 'which', 'who', 'why', 'will', 'with', 'would', 'you', 'your' );

	/**
	 * Split docs into chunks.
	 *
	 * @param list<array{url: string, title: string, updated: string, text: string}> $docs            Docs.
	 * @param float                                                                  $chars_per_token Calibration for token estimates.
	 * @return list<array{doc: int, heading: string, text: string, tokens: int}>
	 */
	public static function chunk( array $docs, float $chars_per_token ): array {
		$max    = (int) floor( self::MAX_CHUNK_TOKENS * $chars_per_token );
		$chunks = array();
		foreach ( array_values( $docs ) as $i => $doc ) {
			foreach ( self::split_at( (string) $doc['text'], '## ' ) as [ $h2, $section ] ) {
				$parts = strlen( $section ) > $max ? self::split_at( $section, '### ' ) : array( array( '', $section ) );
				foreach ( $parts as [ $h3, $part ] ) {
					$heading = trim( $h2 . ( '' !== $h3 ? ' > ' . $h3 : '' ) );
					foreach ( strlen( $part ) > $max ? self::split_paragraphs( $part, $max ) : array( $part ) as $piece ) {
						$piece = trim( $piece );
						if ( '' === $piece ) {
							continue;
						}
						$chunks[] = array(
							'doc'     => $i,
							'heading' => $heading,
							'text'    => $piece,
							'tokens'  => (int) ceil( strlen( $piece ) / $chars_per_token ),
						);
					}
				}
			}
		}
		return $chunks;
	}

	/**
	 * Split a text at lines starting with a marker (`## ` or `### `), outside code fences. The text
	 * before the first marker is a part with an empty heading. Each part keeps its heading line.
	 *
	 * @param string $text   Text.
	 * @param string $marker Line prefix.
	 * @return list<array{0: string, 1: string}> [ heading, text ] pairs.
	 */
	private static function split_at( string $text, string $marker ): array {
		$parts   = array();
		$heading = '';
		$buffer  = array();
		$fenced  = false;
		foreach ( explode( "\n", $text ) as $line ) {
			if ( str_starts_with( $line, '```' ) ) {
				$fenced = ! $fenced;
			}
			if ( ! $fenced && str_starts_with( $line, $marker ) ) {
				if ( $buffer ) {
					$parts[] = array( $heading, implode( "\n", $buffer ) );
				}
				$heading = trim( substr( $line, strlen( $marker ) ) );
				$buffer  = array( $line );
				continue;
			}
			$buffer[] = $line;
		}
		if ( $buffer ) {
			$parts[] = array( $heading, implode( "\n", $buffer ) );
		}
		return $parts;
	}

	/**
	 * Pack paragraphs (blank-line separated, code fences whole) into pieces of at most $max bytes.
	 * A single paragraph longer than $max is its own piece.
	 *
	 * @param string $text Text.
	 * @param int    $max  Max bytes.
	 * @return list<string>
	 */
	private static function split_paragraphs( string $text, int $max ): array {
		$paragraphs = array();
		$current    = '';
		$fenced     = false;
		foreach ( explode( "\n", $text ) as $line ) {
			if ( str_starts_with( $line, '```' ) ) {
				$fenced = ! $fenced;
			}
			if ( ! $fenced && '' === trim( $line ) ) {
				if ( '' !== $current ) {
					$paragraphs[] = $current;
					$current      = '';
				}
				continue;
			}
			$current .= ( '' === $current ? '' : "\n" ) . $line;
		}
		if ( '' !== $current ) {
			$paragraphs[] = $current;
		}

		$pieces = array();
		$piece  = '';
		foreach ( $paragraphs as $p ) {
			if ( '' !== $piece && strlen( $piece ) + 2 + strlen( $p ) > $max ) {
				$pieces[] = $piece;
				$piece    = '';
			}
			$piece .= ( '' === $piece ? '' : "\n\n" ) . $p;
		}
		if ( '' !== $piece ) {
			$pieces[] = $piece;
		}
		return $pieces;
	}

	/**
	 * Lowercase content words, with a light plural/verb stem so "snippets" finds "snippet".
	 *
	 * @param string $text Text.
	 * @return list<string>
	 */
	public static function terms( string $text ): array {
		preg_match_all( '/[\p{L}\p{N}][\p{L}\p{N}_\-]*/u', mb_strtolower( $text ), $m );
		$out = array();
		foreach ( $m[0] as $word ) {
			if ( mb_strlen( $word ) < 2 || in_array( $word, self::STOP, true ) ) {
				continue;
			}
			$out[] = self::stem( $word );
		}
		return $out;
	}

	/**
	 * A very small stemmer: plurals only ("snippets" → "snippet", "entries" → "entry"). Stripping
	 * -ed/-ing/-es mangles more words than it joins ("cached" vs "cache"), so it does not.
	 *
	 * @param string $word Lowercase word.
	 */
	private static function stem( string $word ): string {
		foreach ( array(
			'ies' => 'y',
			's'   => '',
		) as $suffix => $replace ) {
			if ( mb_strlen( $word ) > strlen( $suffix ) + 3 && str_ends_with( $word, $suffix ) && ! str_ends_with( $word, 'ss' ) ) {
				return substr( $word, 0, -strlen( $suffix ) ) . $replace;
			}
		}
		return $word;
	}

	/**
	 * Every doc's title and URL, one per line (§7.4 b). Stable, so it sits in the cached prefix.
	 *
	 * @param list<array<string, mixed>> $docs Docs.
	 */
	public static function doc_map( array $docs ): string {
		$lines = array();
		foreach ( $docs as $doc ) {
			$lines[] = '- ' . str_replace( "\n", ' ', (string) $doc['title'] ) . ': ' . $doc['url'];
		}
		return implode( "\n", $lines );
	}
}
