<?php
/**
 * The review ask (owner, 1.0): one notice after the 50th answered question.
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Admin;

use P21\Flareo\Conversations\Repository;

defined( 'ABSPATH' ) || exit;

/**
 * Shown only inside Flareo AI's own screens (through Notices::for_screen(), never wp-admin's admin_notices),
 * only to users who can manage_options, once the chatbot has answered REVIEW_AT questions. No reward and no
 * condition (wp.org guideline 9), and no outside call: "Leave a review" is a plain link, and the choice is saved
 * in the user's own meta.
 *
 * Choices: `review` (the link was opened; we can't see whether a review was posted, so it ends the ask),
 * `later` (hidden for SNOOZE seconds), `never` (hidden for good). Per user.
 */
final class Review_Ask {

	/** The notice id (Notices::IDS, the dismiss route). */
	public const ID = 'review';

	/** Answered questions before the ask. */
	public const REVIEW_AT = 50;

	/** "Maybe later": hidden this long. */
	public const SNOOZE = 30 * DAY_IN_SECONDS;

	/** User meta: {state: never} or {until: unix time}. */
	public const META = 'p21_flareo_review_ask';

	/** Where "Leave a review" goes. */
	public const URL = 'https://wordpress.org/support/plugin/flareo/reviews/#new-post';

	/** The choices the dismiss route takes. */
	public const CHOICES = array( 'review', 'later', 'never' );

	/**
	 * The notice for the current user, or null. The count is read only when this user would see it.
	 *
	 * @return array<string, mixed>|null
	 */
	public static function notice(): ?array {
		if ( ! current_user_can( 'manage_options' ) || self::hidden( get_current_user_id() ) ) {
			return null;
		}
		$count = Repository::answered_count();
		if ( $count < self::REVIEW_AT ) {
			return null;
		}
		return array(
			'id'          => self::ID,
			'tone'        => 'info',
			'text'        => sprintf(
				/* translators: %s: number of questions the chatbot has answered. */
				_n(
					'Your chatbot has answered %s visitor question so far; if Flareo AI is useful to you, a short review on WordPress.org helps other site owners find it.',
					'Your chatbot has answered %s visitor questions so far; if Flareo AI is useful to you, a short review on WordPress.org helps other site owners find it.',
					$count,
					'flareo'
				),
				number_format_i18n( $count )
			),
			'dismissible' => false,
			'choices'     => array(
				array(
					'id'    => 'review',
					'label' => __( 'Leave a review', 'flareo' ),
					'url'   => self::URL,
				),
				array(
					'id'    => 'later',
					'label' => __( 'Maybe later', 'flareo' ),
				),
				array(
					'id'    => 'never',
					'label' => __( 'Don\'t ask again', 'flareo' ),
				),
			),
		);
	}

	/**
	 * Whether a user has answered the ask for now (snoozed) or for good.
	 *
	 * @param int $user_id User.
	 */
	public static function hidden( int $user_id ): bool {
		$state = get_user_meta( $user_id, self::META, true );
		if ( ! is_array( $state ) ) {
			return false;
		}
		if ( 'never' === ( $state['state'] ?? '' ) ) {
			return true;
		}
		return (int) ( $state['until'] ?? 0 ) > time();
	}

	/**
	 * Save a user's choice.
	 *
	 * @param int    $user_id User.
	 * @param string $choice  One of CHOICES.
	 */
	public static function choose( int $user_id, string $choice ): bool {
		if ( ! in_array( $choice, self::CHOICES, true ) ) {
			return false;
		}
		$state = 'later' === $choice ? array( 'until' => time() + self::SNOOZE ) : array( 'state' => 'never' );
		update_user_meta( $user_id, self::META, $state );
		return true;
	}
}
