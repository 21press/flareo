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
		self::$activate_new = $fs->get_unique_affix() . '_activate_new';
		// Before admin_menu, where the SDK installs from the request (class-freemius.php _prepare_admin_menu).
		// Core fires admin_menu before admin_init (wp-admin/admin.php), so admin_init would be too late.
		add_action( 'init', array( self::class, 'guard' ), 0 );
		$fs->add_action( 'connect/after_actions', array( self::class, 'print_state' ) );
		// D14 moved the opt-in to its own address (override_exact), and the SDK installs only on that address.
		// Its return link (and the page after a successful opt-in) must carry it too, or a real opt-in
		// comes back to Settings and the SDK does nothing (WAD, re-audit 2).
		$fs->add_filter( 'after_connect_url', static fn( $url ): string => add_query_arg( 'flareo-optin', '1', (string) $url ) );
		// The notice after a refused link: inside the opt-in screen (the SDK hides admin notices there), and
		// in a Flareo screen's own notices when the site is already opted in.
		$fs->add_action( 'connect/before_message', array( self::class, 'refused_notice' ) );
		add_filter( 'p21_flareo_admin_notices', array( self::class, 'refused_screen_notice' ) );
	}

	/** User meta: the live opt-in states (hash and expiry), at most a few. */
	public const STATE_META = 'p21_flareo_optin_state';

	/** How long a state is good for: 15 minutes (ARCH, round 6). */
	public const STATE_TTL = 900;

	/** The query parameter that carries the state through Freemius and back. */
	public const STATE_PARAM = 'flareo_state';

	/**
	 * The SDK's activate-new action for this plugin.
	 *
	 * @var string
	 */
	private static string $activate_new = '';

	/**
	 * A new single-use state for the current user, good for STATE_TTL seconds. Only its hash is stored.
	 *
	 * @return string The state ('' without a user).
	 */
	public static function mint_state(): string {
		$user = get_current_user_id();
		if ( 0 === $user ) {
			return '';
		}
		$state  = bin2hex( random_bytes( 16 ) );
		$live   = self::live_states( $user );
		$live[] = array(
			'hash' => hash( 'sha256', $state ),
			'exp'  => time() + self::STATE_TTL,
		);
		update_user_meta( $user, self::STATE_META, array_slice( $live, -5 ) );
		return $state;
	}

	/**
	 * Uses up a state: true once, for the user it was made for, within its TTL.
	 *
	 * @param string $state The state from the request.
	 */
	public static function consume_state( string $state ): bool {
		$user = get_current_user_id();
		if ( 0 === $user || ! preg_match( '/^[0-9a-f]{32}$/', $state ) ) {
			return false;
		}
		$hash  = hash( 'sha256', $state );
		$live  = self::live_states( $user );
		$match = false;
		foreach ( $live as $i => $row ) {
			if ( hash_equals( $row['hash'], $hash ) ) {
				$match = true;
				unset( $live[ $i ] );
			}
		}
		update_user_meta( $user, self::STATE_META, array_values( $live ) );
		return $match;
	}

	/**
	 * The user's unexpired states.
	 *
	 * @param int $user User id.
	 * @return list<array{hash: string, exp: int}>
	 */
	private static function live_states( int $user ): array {
		$out = array();
		foreach ( (array) get_user_meta( $user, self::STATE_META, true ) as $row ) {
			if ( is_array( $row ) && is_string( $row['hash'] ?? null ) && (int) ( $row['exp'] ?? 0 ) > time() ) {
				$out[] = array(
					'hash' => $row['hash'],
					'exp'  => (int) $row['exp'],
				);
			}
		}
		return $out;
	}

	/**
	 * On the opt-in screen, after the SDK's buttons: mint a state and add it to the return link the
	 * "Allow & Continue" form sends to Freemius, which sends the browser back to it with the keys. The form
	 * posts straight to Freemius, so the state is minted when the screen is shown; the TTL runs from then.
	 */
	public static function print_state(): void {
		$state = self::mint_state();
		if ( '' === $state ) {
			return;
		}
		wp_print_inline_script_tag(
			sprintf(
				'(function(){document.querySelectorAll(\'form input[name="return_url"]\').forEach(function(i){try{var u=new URL(i.value);u.searchParams.set(%1$s,%2$s);i.value=u.toString();}catch(e){}});})();',
				wp_json_encode( self::STATE_PARAM ),
				wp_json_encode( $state )
			)
		);
	}

	/**
	 * On init: the F1 guard. A refused request goes back to the opt-in screen with a notice, so the SDK
	 * never sees it and the keys leave the address bar.
	 */
	public static function guard(): void {
		if ( '' === self::$activate_new || self::allows( self::$activate_new ) ) {
			return;
		}
		wp_safe_redirect( admin_url( 'admin.php?page=flareo&flareo-optin=1&flareo-optin-refused=1' ) );
		exit;
	}

	/**
	 * Audit F1: the SDK's "install with new user" step reads user and install keys from the request and has
	 * its nonce check commented out upstream (SDK 2.13.5, `_install_with_new_user`), so a link alone could
	 * opt the site in to someone else's Freemius account. That request is allowed only with the state this
	 * user's opt-in screen put in the return link (single use, 15 minutes) and the SDK's own nonce.
	 *
	 * @param string $action The SDK's activate-new action (`flareo_activate_new`).
	 * @return bool False when the request must not reach the SDK.
	 */
	public static function allows( string $action ): bool {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- This is the check.
		$asked = static fn( string $key ): string => isset( $_REQUEST[ $key ] ) && is_string( $_REQUEST[ $key ] ) ? strtolower( sanitize_key( wp_unslash( $_REQUEST[ $key ] ) ) ) : '';
		if ( ! is_admin() || ( $action !== $asked( 'action' ) && $action !== $asked( 'fs_action' ) ) ) {
			return true;
		}
		$nonce = isset( $_REQUEST['_wpnonce'] ) && is_string( $_REQUEST['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_REQUEST['_wpnonce'] ) ) : '';
		$state = $asked( self::STATE_PARAM );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		$nonce_ok = '' !== $nonce && false !== wp_verify_nonce( $nonce, $action );
		return self::consume_state( $state ) && $nonce_ok; // The state is used up either way.
	}

	/** The notice's text. */
	public static function refused_text(): string {
		return __( 'That opt-in link was not valid or had expired, so nothing was shared. You can choose again.', 'flareo' );
	}

	/**
	 * Whether this request came back from a refused link.
	 */
	private static function was_refused(): bool {
		return ! empty( $_GET['flareo-optin-refused'] ) && current_user_can( 'manage_options' ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Shows a message only.
	}

	/**
	 * After a refused link, inside the opt-in screen.
	 */
	public static function refused_notice(): void {
		if ( self::was_refused() ) {
			printf( '<div class="fs-error">%s</div>', esc_html( self::refused_text() ) );
		}
	}

	/**
	 * After a refused link, in a Flareo screen's notices (the site is already opted in or skipped).
	 *
	 * @param mixed $notices The screen's notices.
	 * @return array<int, mixed>
	 */
	public static function refused_screen_notice( $notices ): array {
		$notices = (array) $notices;
		if ( self::was_refused() ) {
			$notices[] = array(
				'id'          => 'optin-refused',
				'tone'        => 'warning',
				'text'        => self::refused_text(),
				'dismissible' => true,
			);
		}
		return $notices;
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
