<?php
/**
 * Retention purge, personal data exporter and eraser, privacy policy text (§11).
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Privacy;

use P21\Flareo\AI\Embeddings;
use P21\Flareo\AI\Registry;
use P21\Flareo\Conversations\Repository;
use P21\Flareo\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Conversations are keyed by the visitor's email for export and erasure. An anonymous AI chat has
 * no email; it is removed by the retention purge.
 */
final class Privacy {

	/** A follow-up purge run when one run had more to delete than its bound. */
	public const CRON_MORE = 'p21_flareo_purge_more';


	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_filter( 'wp_privacy_personal_data_exporters', array( self::class, 'register_exporter' ) );
		add_filter( 'wp_privacy_personal_data_erasers', array( self::class, 'register_eraser' ) );
		add_action( 'admin_init', array( self::class, 'policy_text' ) );
	}

	/**
	 * Delete conversations whose last activity is older than the retention period.
	 *
	 * @return int Conversations deleted.
	 */
	public static function purge(): int {
		$repo   = new Repository();
		$before = gmdate( 'Y-m-d H:i:s', time() - DAY_IN_SECONDS * max( 1, (int) Settings::get( 'retention_days' ) ) );
		$empty  = gmdate( 'Y-m-d H:i:s', time() - DAY_IN_SECONDS );
		$total  = 0;
		$more   = false;
		// Bounded work per run; what is left goes on in a follow-up run a few minutes later (§10b).
		for ( $i = 0; $i < 20; $i++ ) {
			$ids = $repo->stale_ids( $before, 500 );
			if ( ! $ids ) {
				break;
			}
			$total += $repo->delete( $ids );
			$more   = 19 === $i;
		}
		// Conversations without a message after 24 h (§10b): a first ask that failed, or rows from
		// before 0.1.7, when POST /conversations still wrote one for anyone.
		for ( $i = 0; $i < 20; $i++ ) {
			$ids = $repo->empty_ids( $empty, 500 );
			if ( ! $ids ) {
				break;
			}
			$total += $repo->delete( $ids );
			$more   = $more || 19 === $i;
		}
		Repository::purge_counters();
		if ( $more && ! wp_next_scheduled( self::CRON_MORE ) ) {
			wp_schedule_single_event( time() + 5 * MINUTE_IN_SECONDS, self::CRON_MORE );
		}
		return $total;
	}

	/**
	 * Register the exporter.
	 *
	 * @param array<string, mixed> $exporters Exporters.
	 * @return array<string, mixed>
	 */
	public static function register_exporter( array $exporters ): array {
		$exporters['flareo'] = array(
			'exporter_friendly_name' => __( 'Flareo AI chats', 'flareo' ),
			'callback'               => array( self::class, 'export' ),
		);
		return $exporters;
	}

	/**
	 * Register the eraser.
	 *
	 * @param array<string, mixed> $erasers Erasers.
	 * @return array<string, mixed>
	 */
	public static function register_eraser( array $erasers ): array {
		$erasers['flareo'] = array(
			'eraser_friendly_name' => __( 'Flareo AI chats', 'flareo' ),
			'callback'             => array( self::class, 'erase' ),
		);
		return $erasers;
	}

	/**
	 * Export the chats of an email.
	 *
	 * @param string $email Email.
	 * @param int    $page  Page (one page holds everything).
	 * @return array{data: list<array<string, mixed>>, done: bool}
	 */
	public static function export( $email, $page = 1 ): array { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.FoundAfterLastUsed -- WordPress passes the page; one page holds everything.
		$repo = new Repository();
		$data = array();
		foreach ( $repo->find_by_email( (string) $email ) as $conversation ) {
			$transcript = array();
			// Every message, in batches of 500 (§10b: no cap at 500).
			for ( $batch = 1; ; $batch++ ) {
				$messages = $repo->messages_page( (int) $conversation['id'], $batch, 500 );
				foreach ( $messages as $message ) {
					$transcript[] = sprintf( '[%s UTC] %s: %s', $message['created_at'], $message['sender'], $message['body'] );
				}
				if ( count( $messages ) < 500 ) {
					break;
				}
			}
			$data[] = array(
				'group_id'    => 'flareo',
				'group_label' => __( 'Help chats', 'flareo' ),
				'item_id'     => 'flareo-' . $conversation['uuid'],
				'data'        => array(
					array(
						'name'  => __( 'Name', 'flareo' ),
						'value' => (string) $conversation['visitor_name'],
					),
					array(
						'name'  => __( 'Email', 'flareo' ),
						'value' => (string) $conversation['visitor_email'],
					),
					array(
						'name'  => __( 'Started', 'flareo' ),
						'value' => (string) $conversation['created_at'] . ' UTC',
					),
					array(
						'name'  => __( 'Page', 'flareo' ),
						'value' => (string) $conversation['page_url'],
					),
					array(
						'name'  => __( 'Transcript', 'flareo' ),
						'value' => implode( "\n", $transcript ),
					),
				),
			);
		}
		return array(
			'data' => $data,
			'done' => true,
		);
	}

	/**
	 * Erase the chats of an email (whole conversations: the messages are the personal data).
	 *
	 * @param string $email Email.
	 * @param int    $page  Page.
	 * @return array{items_removed: bool, items_retained: bool, messages: list<string>, done: bool}
	 */
	public static function erase( $email, $page = 1 ): array { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.FoundAfterLastUsed -- As export().
		$repo    = new Repository();
		$ids     = array_map( static fn( array $c ): int => (int) $c['id'], $repo->find_by_email( (string) $email ) );
		$removed = $repo->delete( $ids );
		return array(
			'items_removed'  => $removed > 0,
			'items_retained' => false,
			'messages'       => array(),
			'done'           => true,
		);
	}

	/**
	 * Who processes the visitor's text for a provider (audit M3): the company, or for the
	 * OpenAI-compatible profile the preset's name, else the base URL's host.
	 *
	 * @param string $provider Provider id.
	 */
	public static function processor( string $provider ): string {
		switch ( $provider ) {
			case 'anthropic':
				return 'Anthropic';
			case 'openai':
				return 'OpenAI';
			case 'google':
				return 'Google';
			case 'compatible':
				$profile = (array) Settings::get( 'compatible' );
				$preset  = Registry::preset( (string) ( $profile['preset'] ?? '' ) );
				if ( null !== $preset && ! in_array( $preset['id'], array( 'custom', 'ollama', 'lmstudio' ), true ) ) {
					return $preset['label'];
				}
				$host = wp_parse_url( (string) ( $profile['base_url'] ?? '' ), PHP_URL_HOST );
				return is_string( $host ) ? $host : '';
			default:
				return '';
		}
	}

	/**
	 * Suggested privacy policy text, naming the AI provider (and the embeddings provider and
	 * Cloudflare Turnstile when they are used) as processors.
	 */
	public static function policy_text(): void {
		if ( ! function_exists( 'wp_add_privacy_policy_content' ) ) {
			return;
		}
		$chat     = (string) Settings::get( 'provider' );
		$provider = self::processor( $chat );
		$embed    = (string) Settings::get( 'embed_provider' );
		$embed    = '' === $embed ? $chat : $embed;
		$embedder = 'none' !== $embed && null !== Embeddings::current() ? self::processor( $embed ) : '';
		$days     = (int) Settings::get( 'retention_days' );
		$text     = '<p>' . sprintf(
			/* translators: 1: AI provider, 2: days. */
			esc_html__( 'Our help chat answers questions with AI using our public documentation. The text you type in the chat is sent to %1$s, which processes it on our behalf to write an answer; your name and email are not sent to them. Chats are stored on this site for %2$d days after the last message, then deleted.', 'flareo' ),
			esc_html( '' !== $provider ? $provider : __( 'our AI provider', 'flareo' ) ),
			$days
		) . '</p>' . ( '' !== $embedder && $embedder !== $provider ? '<p>' . sprintf(
			/* translators: %s: embeddings provider. */
			esc_html__( 'To find the right part of our documentation, the text you type is also sent to %s, which turns it into numbers used for search.', 'flareo' ),
			esc_html( $embedder )
		) . '</p>' : '' ) . ( Settings::turnstile_on() ? '<p>' . esc_html__( 'To keep out spam, the chat uses Cloudflare Turnstile. Your browser sends Cloudflare your IP address and some browser details so it can check that you are a person.', 'flareo' ) . '</p>' : '' ) . ( Settings::get( 'voice_input' ) ? '<p>' . esc_html__( 'You can dictate a question instead of typing it. Your browser turns your speech into text; in some browsers (such as Chrome and Edge) the audio is sent to the browser maker\'s speech service (Google or Microsoft) for this. This site never receives the audio, only the text you choose to send.', 'flareo' ) . '</p>' : '' ) . '<p>' . esc_html__( 'If you ask to talk to a human, we store your name and email with the chat and email the conversation to our support team, who reply to you by email. You can ask us to export or erase your chats.', 'flareo' ) . '</p><p>' . esc_html__( 'While you chat, your browser keeps the conversation in this tab\'s session storage so it stays visible as you move between pages. It is removed when you close the tab.', 'flareo' ) . '</p>';
		wp_add_privacy_policy_content( __( 'Flareo AI', 'flareo' ), wp_kses_post( $text ) );
	}
}
