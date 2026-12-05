<?php
/**
 * The Freemius opt-in screen's text (Stage 0, PLAN §9): what is shared, what never is, no offers.
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * Replaces the SDK's default opt-in copy ("…educational content, and occasional offers…"). The list
 * matches what Freemius SDK 2.13 sends after an opt-in with this plugin's settings: the profile, site and
 * events permissions, plus the plugins-and-themes list only when the admin leaves that switch on.
 * Flareo AI asks for no newsletter permission. Skip stays.
 */
final class Optin {

	/**
	 * Hook the texts into the plugin's Freemius instance.
	 *
	 * @param \Freemius $fs The SDK instance.
	 */
	public static function hooks( $fs ): void {
		$fs->add_filter( 'connect-header', array( self::class, 'header' ) );
		$fs->add_filter( 'connect-header_on-update', array( self::class, 'header' ) );
		$fs->add_filter( 'connect_message', array( self::class, 'message' ) );
		$fs->add_filter( 'connect_message_on_update', array( self::class, 'message_on_update' ) );
		$fs->add_filter( 'permission_user_tooltip', array( self::class, 'profile_tooltip' ) );
		$fs->add_filter( 'show_admin_notice', array( self::class, 'only_on_flareo_screens' ) );
	}

	/**
	 * Flareo's Freemius notices show only on Flareo's own screens (PLAN §9a row 11). Until the admin opts
	 * in or skips, the SDK puts "You are just one step away" (not dismissible) or, after an update from
	 * 0.5.0, "We made a few tweaks" on every admin screen. The opt-in stays reachable: the activation
	 * redirect, the Plugins row's "Opt In" link, and these notices on Flareo's screens.
	 *
	 * @param bool|mixed $show Whether the SDK would show the notice.
	 */
	public static function only_on_flareo_screens( $show ): bool {
		$page = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Which screen this is; nothing is changed.
		return true === $show && ( 'flareo' === $page || str_starts_with( $page, 'flareo-' ) );
	}

	/**
	 * The heading, as HTML (the SDK prints it as is).
	 */
	public static function header(): string {
		return '<h2 style="text-align: center">' . esc_html__( 'Share basic usage data with 21Press?', 'flareo' ) . '</h2>';
	}

	/**
	 * The plain text of the message (tests and the report read this).
	 */
	public static function text(): string {
		return __( 'You can share basic usage data with 21Press through Freemius, the service we use for it. It helps us find and fix compatibility problems.', 'flareo' )
			. ' ' . __( 'If you allow it, Freemius receives: your WordPress user\'s first and last name and email address; this site\'s address and title, its language, and its WordPress and PHP versions; the Flareo AI and Freemius SDK versions; and whether Flareo AI is active, deactivated or uninstalled (with your reason, if you give one). The list of installed plugins and themes (names, slugs, versions, active or not) is shared only if you leave that switch on below.', 'flareo' )
			. ' ' . __( 'Your site content, your AI provider keys and your visitors\' chats are never shared. No offers and no marketing email.', 'flareo' )
			. ' ' . __( 'Skip shares nothing, and Flareo AI works the same either way. You can opt out at any time from the Plugins screen.', 'flareo' );
	}

	/**
	 * The message, as HTML.
	 */
	public static function message(): string {
		return esc_html( self::text() );
	}

	/**
	 * The message for sites that update from Flareo 0.5.0 (the confetti plugin), as HTML.
	 */
	public static function message_on_update(): string {
		return esc_html( __( 'Flareo is now Flareo AI, a chat box for your site.', 'flareo' ) . ' ' . self::text() );
	}

	/**
	 * The profile permission's tooltip, without the SDK's "special offers".
	 */
	public static function profile_tooltip(): string {
		return __( 'So 21Press can reply if you contact us. No offers and no marketing email.', 'flareo' );
	}
}
