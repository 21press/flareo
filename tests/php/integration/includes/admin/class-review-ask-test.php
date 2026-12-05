<?php
/**
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Integration;

use P21\Flareo\Admin\Notices;
use P21\Flareo\Admin\Review_Ask;
use P21\Flareo\Conversations\Repository;
use P21\Flareo\Schema;
use P21\Flareo\Tests\Support\Integration_Test_Case;

/**
 * The review ask (owner, 1.0): after the 50th answered question, one notice on Flareo AI's screens, to
 * manage_options users only. "Maybe later" hides it for 30 days, "Don't ask again" and "Leave a review" for
 * good; per user, in user meta. No outside call.
 *
 * @covers \P21\Flareo\Admin\Review_Ask
 * @covers \P21\Flareo\Admin\Notices
 * @covers \P21\Flareo\Conversations\Repository
 */
final class Review_Ask_Test extends Integration_Test_Case {

	/**
	 * Outside requests seen.
	 *
	 * @var list<string>
	 */
	private array $outside = array();

	public function set_up(): void {
		parent::set_up();
		global $wpdb;
		$wpdb->query( 'DELETE FROM ' . Schema::usage() ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.NotPrepared
		$this->outside = array();
		$this->answer_http(
			function ( string $url ) {
				$this->outside[] = $url;
				return new \WP_Error( 'not_in_tests', $url );
			}
		);
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
	}

	/**
	 * Record answers as the chatbot does.
	 *
	 * @param int    $n         Calls.
	 * @param bool   $estimated Aborted streams.
	 * @param string $surface   Surface.
	 */
	private function answers( int $n, bool $estimated = false, string $surface = 'chatbot' ): void {
		for ( $i = 0; $i < $n; $i++ ) {
			Repository::usage_add( 'mock-model', 10, 10, 0.0, $surface, 0, $estimated );
		}
	}

	/**
	 * The review notice on a Flareo screen for the current user, or null.
	 *
	 * @return array<string, mixed>|null
	 */
	private function ask(): ?array {
		foreach ( Notices::for_screen( 'settings' ) as $notice ) {
			if ( Review_Ask::ID === $notice['id'] ) {
				return $notice;
			}
		}
		return null;
	}

	public function test_not_before_the_50th_answer_then_once_it_is_reached(): void {
		$this->answers( 49 );
		$this->assertSame( 49, Repository::answered_count() );
		$this->assertNull( $this->ask(), '49 answers: no ask' );
		$this->answers( 1 );
		$ask = $this->ask();
		$this->assertNotNull( $ask, 'the 50th answer' );
		$this->assertStringContainsString( 'answered 50 visitor questions so far', $ask['text'] );
		$this->assertSame( array( 'review', 'later', 'never' ), array_column( $ask['choices'], 'id' ) );
		$this->assertSame( array( 'Leave a review', 'Maybe later', 'Don\'t ask again' ), array_column( $ask['choices'], 'label' ) );
		$this->assertSame( 'https://wordpress.org/support/plugin/flareo/reviews/#new-post', $ask['choices'][0]['url'] );
		$this->assertFalse( $ask['dismissible'], 'the three choices are the only way out' );
		$this->assertSame( array(), $this->outside, 'no outside call' );
	}

	public function test_aborted_streams_and_other_surfaces_are_not_answers(): void {
		$this->answers( 45 );
		$this->answers( 10, true );
		$this->answers( 10, false, 'other' );
		$this->assertSame( 45, Repository::answered_count() );
		$this->assertNull( $this->ask() );
	}

	public function test_the_ask_states_the_current_count(): void {
		$this->answers( 51 );
		$this->assertStringContainsString( 'answered 51 visitor questions', $this->ask()['text'] );
	}

	public function test_only_manage_options_users_see_it(): void {
		$this->answers( 60 );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$this->assertNull( Review_Ask::notice() );
		$this->assertSame( array(), Notices::for_screen( 'settings' ) );
		$this->assertSame( 403, $this->rest( 'POST', '/admin/notices/review/dismiss', array( 'choice' => 'never' ) )->get_status() );
	}

	public function test_maybe_later_hides_it_for_30_days_for_this_user_only(): void {
		$this->answers( 50 );
		$me = get_current_user_id();
		$this->assertSame( 200, $this->rest( 'POST', '/admin/notices/review/dismiss', array( 'choice' => 'later' ) )->get_status() );
		$this->assertNull( $this->ask(), 'snoozed' );
		$until = (int) get_user_meta( $me, Review_Ask::META, true )['until'];
		$this->assertEqualsWithDelta( time() + 30 * DAY_IN_SECONDS, $until, 5 );

		update_user_meta( $me, Review_Ask::META, array( 'until' => time() - 1 ) ); // 30 days later.
		$this->assertNotNull( $this->ask(), 'back after the snooze' );

		update_user_meta( $me, Review_Ask::META, array( 'until' => $until ) );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		$this->assertNotNull( $this->ask(), 'another admin still sees it' );
	}

	public function test_dont_ask_again_and_leave_a_review_end_it_for_good(): void {
		$this->answers( 50 );
		foreach ( array( 'never', 'review' ) as $choice ) {
			wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
			$this->assertNotNull( $this->ask() );
			$this->assertSame( 200, $this->rest( 'POST', '/admin/notices/review/dismiss', array( 'choice' => $choice ) )->get_status() );
			$this->assertSame( array( 'state' => 'never' ), get_user_meta( get_current_user_id(), Review_Ask::META, true ), $choice );
			$this->answers( 500 );
			$this->assertNull( $this->ask(), "{$choice}: never again, however many answers" );
		}
		$this->assertSame( array(), $this->outside, 'no outside call' );
	}

	public function test_a_bad_or_missing_choice_is_refused_and_changes_nothing(): void {
		$this->answers( 50 );
		$this->assertSame( 400, $this->rest( 'POST', '/admin/notices/review/dismiss', array( 'choice' => 'forever' ) )->get_status() );
		$this->assertSame( 400, $this->rest( 'POST', '/admin/notices/review/dismiss' )->get_status() );
		$this->assertSame( '', get_user_meta( get_current_user_id(), Review_Ask::META, true ) );
		$this->assertNotNull( $this->ask() );
	}

	public function test_never_in_wp_admins_own_notices(): void {
		$this->answers( 50 );
		set_current_screen( 'dashboard' );
		ob_start();
		do_action( 'admin_notices' );
		$html = (string) ob_get_clean();
		$this->assertStringNotContainsString( 'review on WordPress.org', $html );
		$this->assertStringNotContainsString( 'reviews/#new-post', $html );
	}

	public function test_notice_links_from_a_filter_are_http_only(): void {
		$this->answers( 50 );
		add_filter(
			'p21_flareo_admin_notices',
			static function ( array $out ): array {
				$out[] = array(
					'id'          => 'other',
					'tone'        => 'info',
					'text'        => 'x',
					'dismissible' => true,
					'action'      => array(
						'label' => 'a',
						'url'   => 'javascript:alert(1)',
					),
					'choices'     => array(
						array(
							'id'    => 'c',
							'label' => 'c',
							'url'   => 'data:text/html,hi',
						),
					),
				);
				return $out;
			}
		);
		$notices = Notices::for_screen( 'settings' );
		$other   = $notices[ array_search( 'other', array_column( $notices, 'id' ), true ) ];
		$this->assertSame( '', $other['action']['url'] );
		$this->assertSame( '', $other['choices'][0]['url'] );
		$this->assertSame( Review_Ask::URL, $this->ask()['choices'][0]['url'], 'the review link passes' );
	}

	public function test_uninstall_removes_the_choice(): void {
		$this->assertStringContainsString( "'" . Review_Ask::META . "'", (string) file_get_contents( P21_FLAREO_DIR . '/uninstall.php' ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
	}
}
