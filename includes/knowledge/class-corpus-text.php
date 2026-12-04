<?php
/**
 * Prompt text of the docs and knowledge entries (§7.3, §7.6). Pure.
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Knowledge;

defined( 'ABSPATH' ) || exit;

/**
 * How docs and knowledge entries look in the prompt. The index (W1) stores the docs as chunks; this
 * class only formats.
 */
final class Corpus_Text {

	/** Characters per token when no exact count exists: measured 2.8 on English product docs (§7.4). */
	public const CHARS_PER_TOKEN = 2.8;

	/**
	 * Knowledge entries as prompt docs: `<doc kind="knowledge" id="kb-12" n="1" title="…" updated="…">`,
	 * with no URL (§7.6). `n` (W7) is the citation number: entries are 1..m in this order.
	 *
	 * @param list<array{id: int, title: string, updated: string, text: string}> $entries Entries.
	 */
	public static function format_knowledge( array $entries ): string {
		$out = array();
		foreach ( array_values( $entries ) as $i => $entry ) {
			$out[] = sprintf(
				"<doc kind=\"knowledge\" id=\"kb-%d\" n=\"%d\" title=\"%s\" updated=\"%s\">\n%s\n</doc>",
				(int) $entry['id'],
				$i + 1,
				htmlspecialchars( $entry['title'], ENT_QUOTES, 'UTF-8' ),
				htmlspecialchars( $entry['updated'], ENT_QUOTES, 'UTF-8' ),
				str_ireplace( array( '</doc>', '</knowledge>' ), array( '&lt;/doc>', '&lt;/knowledge>' ), $entry['text'] )
			);
		}
		return implode( "\n\n", $out );
	}

	/**
	 * The `<knowledge>` block of the cached prompt prefix ('' when there are no entries).
	 *
	 * @param string $kb_text format_knowledge() output.
	 */
	public static function knowledge_block( string $kb_text ): string {
		return '' === $kb_text ? '' : "\n\n<knowledge>\n" . $kb_text . "\n</knowledge>";
	}

	/**
	 * Docs as the prompt block: `<doc n="1" url="…" title="…" updated="…">text</doc>`. The `n`
	 * attribute (W7) is the citation number, when the caller numbered the docs.
	 *
	 * @param list<array{url: string, title: string, updated: string, text: string, n?: int}> $docs Docs.
	 */
	public static function format( array $docs ): string {
		$out = array();
		foreach ( $docs as $doc ) {
			$out[] = sprintf(
				"<doc%s url=\"%s\" title=\"%s\" updated=\"%s\">\n%s\n</doc>",
				isset( $doc['n'] ) ? ' n="' . (int) $doc['n'] . '"' : '',
				htmlspecialchars( $doc['url'], ENT_QUOTES, 'UTF-8' ),
				htmlspecialchars( $doc['title'], ENT_QUOTES, 'UTF-8' ),
				htmlspecialchars( $doc['updated'], ENT_QUOTES, 'UTF-8' ),
				str_replace( '</doc>', '&lt;/doc>', $doc['text'] )
			);
		}
		return implode( "\n\n", $out );
	}

	/**
	 * Rough token count of a text.
	 *
	 * @param string $text Text.
	 */
	public static function estimate_tokens( string $text ): int {
		return (int) ceil( strlen( $text ) / self::CHARS_PER_TOKEN );
	}
}
