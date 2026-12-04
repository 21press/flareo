<?php
/**
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Integration;

use P21\Flareo\Admin\Notices;
use P21\Flareo\Conversations\Repository;
use P21\Flareo\Mail\Transport;
use P21\Flareo\Tests\Support\Integration_Test_Case;

/**
 * W10: the classic notices outside Flareo AI's screens are dismissible, stay dismissed while their
 * condition is the same, come back when it changes, and clear themselves when it is gone.
 *
 * @covers \P21\Flareo\Admin\Notices::classic_open
 */
final class Classic_Notices_Test extends Integration_Test_Case {

	/**
	 * A conversation whose handoff email failed.
	 */
	private function failed_handoff(): void {
		$repo = new Repository();
		$row  = $repo->create( 'hash-' . wp_generate_password( 8, false ), home_url( '/' ), '' );
		$repo->update( (int) $row['id'], array( 'email_status' => 'failed' ) );
	}

	/**
	 * What Transport::notices() prints on a non-Flareo screen.
	 */
	private function printed(): string {
		Notices::flush();
		ob_start();
		Transport::notices();
		return (string) ob_get_clean();
	}

	public function test_a_dismissed_notice_stays_hidden_until_its_condition_changes(): void {
		$this->assertSame( '', $this->printed(), 'nothing failed: no notice' );
		$this->failed_handoff();
		$html = $this->printed();
		$this->assertStringContainsString( 'class="notice notice-warning is-dismissible" data-flareo-notice="handoffs-failed"', $html );
		$this->assertNotFalse( has_action( 'admin_footer', array( Notices::class, 'dismiss_script' ) ), 'the dismiss script is printed in the footer' );

		$this->assertSame( 200, $this->rest( 'POST', '/admin/notices/handoffs-failed/dismiss' )->get_status() );
		$this->assertSame( '', $this->printed(), 'dismissed' );

		$this->failed_handoff();
		$this->assertStringContainsString( 'data-flareo-notice="handoffs-failed"', $this->printed(), 'a second failure brings it back' );
	}

	public function test_the_dismiss_script_posts_to_the_route_with_a_nonce(): void {
		ob_start();
		Notices::dismiss_script();
		$js = (string) ob_get_clean();
		$this->assertStringContainsString( 'admin/notices/', $js );
		$this->assertStringContainsString( 'X-WP-Nonce', $js );
		$this->assertStringContainsString( wp_create_nonce( 'wp_rest' ), $js );
	}
}
