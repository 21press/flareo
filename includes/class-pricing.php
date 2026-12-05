<?php
/**
 * Estimated cost of one AI call, for the spend cap (§10, §13).
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo;

defined( 'ABSPATH' ) || exit;

/**
 * Prices in USD per million tokens from the model registry (includes/ai/models.json, W4), with the
 * owner's overrides (Settings `prices`) on top.
 * An estimate for the cap, not a bill. A model not in the table is priced as the most expensive
 * known model, so a new model can never slip under the cap. Sites override with the
 * `p21_flareo_model_prices` filter.
 */
final class Pricing {

	/**
	 * Known models: input, cache write (5 min), cache read, output.
	 *
	 * @return array<string, array{input: float, cache_write: float, cache_read: float, output: float}>
	 */
	public static function table(): array {
		// The registry (includes/ai/models.json, W4), then the owner's overrides from Settings.
		$table         = AI\Registry::prices();
		$table['mock'] = array(
			'input'       => 0.0,
			'cache_write' => 0.0,
			'cache_read'  => 0.0,
			'output'      => 0.0,
		);
		foreach ( (array) Settings::get( 'prices' ) as $model => $price ) {
			$in              = (float) ( $price['in'] ?? 0 );
			$table[ $model ] = array(
				'input'       => $in,
				'cache_write' => $in,
				'cache_read'  => min( $in, (float) ( $table[ $model ]['cache_read'] ?? $in ) ),
				'output'      => (float) ( $price['out'] ?? 0 ),
			);
		}
		/**
		 * Filters the price table (USD per million tokens).
		 *
		 * @param array $table Prices by model id.
		 */
		return (array) \P21\Flareo\Hooks::filter( 'model_prices', $table );
	}

	/**
	 * Prices of a model; an unknown model gets the highest price of each kind.
	 *
	 * @param string $model Model id.
	 * @return array{input: float, cache_write: float, cache_read: float, output: float}
	 */
	public static function for_model( string $model ): array {
		$table = self::table();
		if ( isset( $table[ $model ] ) ) {
			return $table[ $model ];
		}
		$max = array(
			'input'       => 0.0,
			'cache_write' => 0.0,
			'cache_read'  => 0.0,
			'output'      => 0.0,
		);
		foreach ( $table as $prices ) {
			foreach ( $max as $kind => $value ) {
				$max[ $kind ] = max( $value, (float) ( $prices[ $kind ] ?? 0 ) );
			}
		}
		return $max;
	}

	/**
	 * Cost of one call. Haiku-class models bill the whole request at 5× once the prompt passes
	 * 100,000 tokens (§7.4); the context budget keeps prompts under it, and this counts it if not.
	 *
	 * @param string             $model Model id.
	 * @param array<string, int> $usage input, cache_write, cache_read, output token counts.
	 */
	public static function cost( string $model, array $usage ): float {
		$p      = self::for_model( $model );
		$prompt = (int) ( $usage['input'] ?? 0 ) + (int) ( $usage['cache_write'] ?? 0 ) + (int) ( $usage['cache_read'] ?? 0 );
		$cost   = ( (int) ( $usage['input'] ?? 0 ) * $p['input']
			+ (int) ( $usage['cache_write'] ?? 0 ) * $p['cache_write']
			+ (int) ( $usage['cache_read'] ?? 0 ) * $p['cache_read']
			+ (int) ( $usage['output'] ?? 0 ) * $p['output'] ) / 1000000;
		if ( str_starts_with( $model, 'claude-haiku-5' ) && $prompt > 100000 ) {
			$cost *= 5;
		}
		return $cost;
	}
}
