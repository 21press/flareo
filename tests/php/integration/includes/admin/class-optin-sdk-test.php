<?php
/**
 * The opt-in return through the real Freemius SDK, with its API answered here.
 *
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Integration;

use P21\Flareo\Admin\Admin_Page;
use P21\Flareo\Admin\Optin;
use P21\Flareo\Tests\Support\Integration_Test_Case;

/**
 * ARCH, after WAD's re-audit 2:
 * - the return link from Freemius is the guarded opt-in address, and a valid first use reaches the SDK's
 *   install step (note 2);
 * - the guard uses up a state only on a request the SDK acts on;
 * - a Freemius API failure during the install goes back to the opt-in with a notice, not the SDK's
 *   fatal error (note 1).
 * No request leaves the machine: api.freemius.com is answered by the test.
 *
 * @covers \P21\Flareo\Admin\Optin
 */
final class Optin_Sdk_Test extends Integration_Test_Case {

	/**
	 * Whether the plans call fails (the outage of note 1).
	 *
	 * @var bool
	 */
	private bool $plans_fail = false;

	/**
	 * Freemius's "is on" flag before the test.
	 *
	 * @var mixed
	 */
	private $was_on;

	/**
	 * Globals the test changes.
	 *
	 * @var array<int, mixed>
	 */
	private array $saved = array();

	/**
	 * An administrator, the SDK in activation mode (the state after activating, before a choice), and the
	 * Freemius API answered here.
	 */
	public function set_up(): void {
		parent::set_up();
		global $menu, $submenu, $_registered_pages;
		$this->saved = array( $_GET, $_REQUEST, $_SERVER['REQUEST_URI'] ?? '', $menu, $submenu, $_registered_pages ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		set_current_screen( 'dashboard' );
		$on = new \ReflectionProperty( \Freemius::class, '_is_on' );
		$on->setAccessible( true ); // phpcs:ignore Generic.PHP.DeprecatedFunctions -- Needed before PHP 8.1 semantics; harmless after.
		$fs           = p21_flareo_fs();
		$this->was_on = $on->isInitialized( $fs ) ? $on->getValue( $fs ) : null;
		$on->setValue( $fs, true );
		$this->assertFalse( $fs->is_registered() );
		$this->assertTrue( $fs->is_activation_mode() );
		\FS_Api::clear_cache(); // The SDK falls back to a cached answer when the API fails.
		$this->answer_http( fn( string $url ) => $this->freemius( $url ) );
		add_filter( 'wp_redirect', array( self::class, 'stop' ) );
	}

	/**
	 * Undo the SDK's account (as a deactivation would) and the globals.
	 */
	public function tear_down(): void {
		global $menu, $submenu, $_registered_pages;
		$fs = p21_flareo_fs();
		self::forget_account();
		\FS_Api::clear_cache();
		$_REQUEST = array(); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		Optin::guard(); // Ends this request's install.
		$on = new \ReflectionProperty( \Freemius::class, '_is_on' );
		$on->setAccessible( true ); // phpcs:ignore Generic.PHP.DeprecatedFunctions
		$on->setValue( $fs, $this->was_on );
		remove_filter( 'wp_redirect', array( self::class, 'stop' ) );
		[ $_GET, $_REQUEST, $_SERVER['REQUEST_URI'], $menu, $submenu, $_registered_pages ] = $this->saved; // phpcs:ignore WordPress.Security.NonceVerification.Recommended, WordPress.WP.GlobalVariablesOverride.Prohibited
		set_current_screen( 'front' );
		parent::tear_down();
	}

	/**
	 * Undo an opt-in: the SDK's own account deletion, then its in-memory account (a request would end
	 * here and the next one would load nothing; a test goes on in the same process).
	 */
	private static function forget_account(): void {
		$fs = p21_flareo_fs();
		if ( self::stored() ) {
			$fs->delete_account_event( false );
		}
		foreach ( array( '_user', '_site', '_plans', '_licenses' ) as $name ) {
			$property = new \ReflectionProperty( \Freemius::class, $name );
			$property->setAccessible( true ); // phpcs:ignore Generic.PHP.DeprecatedFunctions
			$property->setValue( $fs, false );
		}
	}

	/**
	 * Whether this site's Freemius account is stored (what the next request would load).
	 */
	private static function stored(): bool {
		$accounts = get_option( 'fs_accounts' );
		return is_array( $accounts ) && isset( $accounts['sites']['flareo'] ) && is_object( $accounts['sites']['flareo'] );
	}

	/**
	 * Throw instead of the redirect's exit.
	 *
	 * @param string $to Where to.
	 * @throws \RuntimeException Always.
	 */
	public static function stop( string $to ): string {
		throw new \RuntimeException( $to ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- Test only.
	}

	/**
	 * Freemius's API, made up: the user, the install, the plans (or an outage for the plans).
	 *
	 * @param string $url The request.
	 * @return array|\WP_Error
	 */
	private function freemius( string $url ) {
		if ( ! preg_match( '#^https://api\.freemius\.com(/[^?]*)#', $url, $m ) ) {
			return new \WP_Error( 'http_request_failed', 'Not Freemius.' );
		}
		$now  = gmdate( 'Y-m-d H:i:s' );
		$code = 200;
		$body = array();
		if ( preg_match( '#/users/(\d+)\.json$#', $m[1], $u ) ) {
			$body = array(
				'id'          => (int) $u[1],
				'public_key'  => 'pk_user',
				'secret_key'  => 'sk_user',
				'email'       => 'admin@example.org',
				'is_verified' => true,
				'created'     => $now,
			);
		} elseif ( preg_match( '#/installs/(\d+)\.json$#', $m[1], $i ) ) {
			$body = array(
				'id'         => (int) $i[1],
				'site_id'    => 7,
				'plugin_id'  => 22563,
				'user_id'    => 1,
				'url'        => home_url(),
				'plan_id'    => 9001,
				'is_active'  => true,
				'public_key' => 'pk_install',
				'secret_key' => 'sk_install',
				'created'    => $now,
			);
		} elseif ( preg_match( '#/plans\.json$#', $m[1] ) && $this->plans_fail ) {
			$code = 503;
			$body = array(
				'error' => array(
					'type'    => 'ServiceUnavailable',
					'message' => 'Down.',
					'code'    => 'service_unavailable',
					'http'    => 503,
				),
			);
		} elseif ( preg_match( '#/plans\.json$#', $m[1] ) ) {
			$body = array(
				'plans' => array(
					array(
						'id'        => 9001,
						'plugin_id' => 22563,
						'name'      => 'free',
						'title'     => 'Free',
						'created'   => $now,
					),
				),
			);
		} elseif ( preg_match( '#/licenses\.json$#', $m[1] ) ) {
			$body = array( 'licenses' => array() );
		} elseif ( preg_match( '#/ping\.json$#', $m[1] ) ) {
			$body = array( 'api' => 'pong' );
		}
		return array(
			'headers'  => array(
				'content-type' => 'application/json',
				'x-api-server' => 'test', // Without it the SDK treats the answer as blocked.
			),
			'body'     => (string) wp_json_encode( $body ),
			'response' => array(
				'code'    => $code,
				'message' => '',
			),
			'cookies'  => array(),
			'filename' => null,
		);
	}

	/**
	 * The paths the SDK asked the API for.
	 *
	 * @return list<string>
	 */
	private function asked(): array {
		$out = array();
		foreach ( $this->http as $call ) {
			$out[] = strtoupper( (string) ( $call['args']['method'] ?? 'GET' ) ) . ' ' . (string) wp_parse_url( $call['url'], PHP_URL_PATH );
		}
		return $out;
	}

	/**
	 * The return link as Freemius sends the browser back: the form's return_url with the state the opt-in
	 * screen added, plus the keys Freemius appends.
	 */
	private function return_link(): string {
		$fs = p21_flareo_fs();
		ob_start();
		Optin::print_state();
		preg_match( '/"([0-9a-f]{32})"/', (string) ob_get_clean(), $m );
		$this->assertNotEmpty( $m[1] ?? '' );
		return add_query_arg(
			array(
				Optin::STATE_PARAM   => $m[1],
				'user_id'            => '1',
				'user_public_key'    => 'pk_user',
				'user_secret_key'    => 'sk_user',
				'install_id'         => '2',
				'install_public_key' => 'pk_install',
				'install_secret_key' => 'sk_install',
			),
			(string) $fs->get_opt_in_params()['return_url']
		);
	}

	/**
	 * Run what wp-admin runs on admin_menu for this address: Flareo's menu, the guard, then the SDK.
	 *
	 * @param string $link The address.
	 * @return string Where the request was sent ('' when it was not).
	 */
	private function open( string $link ): string {
		global $menu, $submenu, $_registered_pages;
		$query = array();
		parse_str( (string) wp_parse_url( $link, PHP_URL_QUERY ), $query );
		$_GET                   = $query; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$_REQUEST               = $query; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$_SERVER['REQUEST_URI'] = (string) wp_parse_url( $link, PHP_URL_PATH ) . '?' . (string) wp_parse_url( $link, PHP_URL_QUERY );
		$menu                   = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$submenu                = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$_registered_pages      = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		try {
			Admin_Page::menu();
			Optin::guard();
			p21_flareo_fs()->_prepare_admin_menu();
		} catch ( \RuntimeException $e ) {
			return $e->getMessage();
		}
		return '';
	}

	public function test_the_return_link_is_the_guarded_opt_in_address_and_a_valid_first_use_installs(): void {
		$fs = p21_flareo_fs();
		$this->assertSame( 999999998, has_action( 'admin_menu', array( Optin::class, 'guard' ) ), 'just before the SDK (admin_menu, its lowest priority)' );
		$link = $this->return_link();

		// The form's return link carries every argument of the guarded opt-in address, so the SDK acts on it.
		$need = array();
		$have = array();
		parse_str( (string) wp_parse_url( $fs->get_activation_url(), PHP_URL_QUERY ), $need );
		parse_str( (string) wp_parse_url( $link, PHP_URL_QUERY ), $have );
		$this->assertSame( array( 'page' => 'flareo', 'flareo-optin' => '1' ), $need );
		$this->assertSame( $need, array_intersect_key( $have, $need ) );
		$this->assertSame( wp_parse_url( $fs->get_activation_url(), PHP_URL_PATH ), wp_parse_url( $link, PHP_URL_PATH ) );

		$this->assertSame( '', $this->open( $link ), 'not refused' );
		$asked = $this->asked();
		$this->assertContains( 'GET /v1/installs/2.json', $asked, 'the SDK\'s install step ran with the keys from the link' );
		$this->assertContains( 'GET /v1/users/1/plugins/22563/plans.json', $asked );
		$this->assertTrue( $fs->is_registered(), 'the opt-in finished' );
		$this->assertTrue( self::stored(), 'and the account is stored' );
		$this->assertSame( 2, (int) $fs->get_site()->id );

		self::forget_account();
		$this->http = array();
		$to         = $this->open( $link );
		$this->assertStringContainsString( 'flareo-optin-refused=1', $to, 'the same link again is refused' );
		$this->assertSame( array(), $this->asked(), 'no SDK call' );
	}

	public function test_a_request_the_sdk_ignores_does_not_use_up_the_state(): void {
		$link = $this->return_link();
		// Freemius's link without the opt-in address (as before the fix of note 2): the SDK ignores it in
		// activation mode, so the guard lets it be and keeps the state.
		$elsewhere = remove_query_arg( 'flareo-optin', $link );
		$this->assertSame( '', $this->open( $elsewhere ) );
		$this->assertSame( array(), $this->asked(), 'the SDK did nothing' );
		$this->assertFalse( p21_flareo_fs()->is_registered() );
		$this->assertFalse( self::stored() );

		// The SDK compares loosely ("01" == "1"); so does the guard.
		$this->assertSame( '', $this->open( add_query_arg( 'flareo-optin', '01', $link ) ) );
		$this->assertTrue( self::stored(), 'the state was still good, and the SDK installed' );
	}

	public function test_an_api_failure_during_the_install_returns_to_the_opt_in_with_a_notice_not_a_fatal(): void {
		$this->plans_fail = true;
		$to               = $this->open( $this->return_link() );
		$this->assertStringContainsString( 'page=flareo&flareo-optin=1&flareo-optin-failed=1', $to, 'stopped before the SDK stores the account' );
		$this->assertContains( 'GET /v1/users/1/plugins/22563/plans.json', $this->asked() );
		$this->assertFalse( self::stored(), 'nothing stored' );
		self::forget_account(); // The request ended at the redirect; the user object lived only in memory.

		$_GET = array( 'flareo-optin-failed' => '1' ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		ob_start();
		p21_flareo_fs()->do_action( 'connect/before_message', 'activation' );
		$this->assertStringContainsString( 'could not be reached', (string) ob_get_clean(), 'inside the opt-in screen' );
		$this->assertContains( 'optin-failed', array_column( \P21\Flareo\Admin\Notices::for_screen( 'settings' ), 'id' ) );
	}

	public function test_a_plans_sync_outside_an_opt_in_is_left_alone(): void {
		$_REQUEST = array(); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		Optin::guard(); // A request that is not an opt-in return.
		Optin::plans_synced( false ); // The SDK's daily sync with the API down: the stored plans stay.
		$this->assertTrue( true, 'no redirect' );
	}
}
