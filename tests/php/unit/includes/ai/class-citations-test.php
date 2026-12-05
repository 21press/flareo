<?php
/**
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Unit;

use P21\Flareo\AI\Citations;
use P21\Flareo\Tests\Support\Source;
use P21\Flareo\Tests\Support\Unit_Test_Case;

/**
 * `[n]` citations against the request's numbering (W7, contract C1).
 *
 * @covers \P21\Flareo\AI\Citations
 */
final class Citations_Test extends Unit_Test_Case {

	protected function set_up(): void {
		parent::set_up();
		Source::load( 'includes/ai/class-citations.php' );
	}

	private function map(): array {
		return array(
			1  => array(
				'n'     => 1,
				'title' => 'Refund policy',
				'url'   => '',
				'kind'  => 'knowledge',
				'id'    => 42,
			),
			2  => array(
				'n'     => 2,
				'title' => 'Snippets',
				'url'   => 'https://example.com/docs/snippets/',
				'kind'  => 'doc',
				'id'    => 7,
			),
			14 => array(
				'n'     => 14,
				'title' => 'Backups',
				'url'   => 'https://example.com/docs/backups/',
				'kind'  => 'doc',
				'id'    => 9,
			),
		);
	}

	public function test_known_numbers_stay_unknown_ones_go_and_cited_is_in_first_use_order(): void {
		$out = Citations::apply( 'Turn it on [14]. Refunds take a week [1][99]. Again [14, 2].', $this->map() );
		$this->assertSame( 'Turn it on [14]. Refunds take a week [1]. Again [14][2].', $out['text'] );
		$this->assertSame( array( 14, 1, 2 ), array_column( $out['cited'], 'n' ) );
		$this->assertSame(
			array(
				'n'     => 14,
				'title' => 'Backups',
				'url'   => 'https://example.com/docs/backups/',
			),
			$out['cited'][0],
			'full objects, so a citation beyond the 8 sources survives'
		);
		$this->assertSame( array( 42 ), $out['kb'], 'a cited knowledge entry counts as used' );
	}

	public function test_a_number_that_is_not_in_the_map_is_stripped_with_its_space(): void {
		$out = Citations::apply( 'Nothing here [99].', $this->map() );
		$this->assertSame( 'Nothing here.', $out['text'] );
		$this->assertSame( array(), $out['cited'] );
	}

	public function test_code_and_markdown_link_texts_are_left_alone(): void {
		$text = "Use `\$a[2]` and see [2](https://example.com/docs/snippets/).\n```\n\$list[14] = 1;\n```\nDone [2].";
		$out  = Citations::apply( $text, $this->map() );
		$this->assertSame( $text, $out['text'] );
		$this->assertSame( array( 2 ), array_column( $out['cited'], 'n' ), 'only the marker outside code and links counts' );
	}

	public function test_injection_text_in_a_marker_position_is_not_a_citation(): void {
		$out = Citations::apply( 'See [<img src=x onerror=alert(1)>] and [1)] and [ 2 ].', $this->map() );
		$this->assertSame( array(), $out['cited'] );
		$this->assertStringContainsString( '<img src=x onerror=alert(1)>', $out['text'], 'left as text; the widget never uses innerHTML' );
	}

	public function test_sources_are_capped_at_eight(): void {
		$items = array();
		for ( $i = 1; $i <= 12; $i++ ) {
			$items[] = array(
				'n'     => $i,
				'title' => 'T' . $i,
				'url'   => 'https://example.com/' . $i,
				'kind'  => 'doc',
			);
		}
		$sources = Citations::sources( $items );
		$this->assertCount( 8, $sources );
		$this->assertSame( array( 'n', 'title', 'url' ), array_keys( $sources[0] ), 'no internal fields leak' );
	}
}
