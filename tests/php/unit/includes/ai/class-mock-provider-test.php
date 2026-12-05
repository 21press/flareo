<?php
/**
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Unit;

use P21\Flareo\AI\Mock_Provider;
use P21\Flareo\AI\Prompt;
use P21\Flareo\Tests\Support\Source;
use P21\Flareo\Tests\Support\Unit_Test_Case;

/**
 * The test provider's replies (R5, screenshot 3): the chat renderer has no italics, so the replies use no
 * `_…_` or `*…*` emphasis; **bold** and links render and stay.
 *
 * @covers \P21\Flareo\AI\Mock_Provider
 */
final class Mock_Provider_Test extends Unit_Test_Case {

	protected function set_up(): void {
		parent::set_up();
		Source::load(
			'includes/class-settings.php',
			'includes/ai/class-registry.php', 'includes/class-connectors.php', 'includes/class-pricing.php',
			'includes/conversations/class-repository.php',
			'includes/class-usage.php',
			'includes/knowledge/class-retriever.php',
			'includes/knowledge/class-corpus-text.php',
			'includes/ai/class-citations.php',
			'includes/ai/interface-provider.php',
			'includes/ai/interface-streaming-provider.php',
			'includes/ai/class-sse-parser.php',
			'includes/ai/class-holdback.php',
			'includes/ai/class-stream-transport.php',
			'includes/ai/class-prompt.php',
			'includes/ai/class-answer.php',
			'includes/ai/class-link-filter.php',
			'includes/ai/class-answerer.php',
			'includes/ai/class-mock-provider.php'
		);
	}

	/**
	 * The reply to a question over a small corpus.
	 *
	 * @param string $question Question.
	 */
	private static function reply( string $question ): string {
		$corpus = "<doc n=\"1\" url=\"https://example.test/shipping/\" title=\"Shipping times\" updated=\"2026-12-01\">\nOrders ship within two days. Shipping times depend on the carrier.\n</doc>\n"
			. "<doc kind=\"knowledge\" id=\"kb-1\" n=\"2\" title=\"Refund policy\" updated=\"2026-12-01\">\nRefunds are paid within 14 days of a return.\n</doc>";
		$prompt = new Prompt( $corpus, '' );
		return ( new Mock_Provider() )->answer( $prompt, array( array( 'role' => 'user', 'content' => $question ) ), array() )->text;
	}

	/**
	 * Every kind of reply: a doc, a knowledge entry, not in the docs, a person asked for.
	 *
	 * @return array<string, array{string, string}>
	 */
	public static function questions(): array {
		return array(
			'doc'       => array( 'How long are shipping times?', 'Read more: [Shipping times](https://example.test/shipping/)' ),
			'knowledge' => array( 'What is the refund policy?', 'From our notes on **Refund policy**' ),
			'not found' => array( 'Do you sell bicycles?', '[[NOT_IN_DOCS]]' ),
			'human'     => array( 'Can I talk to a person?', 'I can connect you with the team' ),
		);
	}

	/**
	 * @dataProvider questions
	 *
	 * @param string $question Question.
	 * @param string $expect   A part of the reply that shows which kind it is.
	 */
	public function test_replies_use_no_underscore_or_single_star_emphasis( string $question, string $expect ): void {
		$text = self::reply( $question );
		$this->assertStringContainsString( $expect, $text );
		$this->assertStringContainsString( "\n\nTest provider: no AI was used.", $text );
		$this->assertDoesNotMatchRegularExpression( '/(^|\s)_\S[^_\n]*_(\s|$)/m', $text, 'no _italic_' );
		$this->assertDoesNotMatchRegularExpression( '/(?<!\*)\*(?!\*)\S[^*\n]*(?<!\*)\*(?!\*)/', $text, 'no *italic*' );
	}
}
