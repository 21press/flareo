<?php
/**
 * Retrieval over the chunks table (W2, W3): keyword, vector and hybrid.
 *
 * @package P21\Flareo
 */

declare( strict_types=1 );

namespace P21\Flareo\Knowledge;

use P21\Flareo\AI\Embeddings;
use P21\Flareo\Schema;

defined( 'ABSPATH' ) || exit;

/**
 * - Keyword: MySQL FULLTEXT on title ×3, heading ×2, content (Chunks::fulltext). Without FULLTEXT
 *   (MySQL < 5.6), BM25 in PHP over keyset batches. BM25 also answers a question FULLTEXT cannot:
 *   one with a content word under 3 characters, or one FULLTEXT finds no rows for (D1).
 * - Vector: cosine over the stored vectors, read in keyset batches of 500 with a running top-k (S4),
 *   so memory stays flat. Up to 3,000 chunks every vector is scanned; above that, the FULLTEXT top
 *   300 is reranked.
 * - Hybrid: both lists merged with reciprocal rank fusion.
 */
final class Search {

	/** Candidates per list. */
	public const TOP_K = 50;

	/** FULLTEXT candidates reranked by vector above the scan ceiling (PLAN §6). */
	public const PREFILTER = 300;

	/** Rows per keyset batch (S4). */
	public const SCAN_BATCH = 500;

	/** The shortest word InnoDB FULLTEXT indexes (innodb_ft_min_token_size, MySQL and MariaDB default). */
	public const FULLTEXT_MIN = 3;

	/**
	 * What the last search did, for the answer's meta and the evals.
	 *
	 * @var array<string, mixed>
	 */
	public static array $last = array();

	/**
	 * Ranked chunk ids for a question.
	 *
	 * @param string $query Question (+ the previous question).
	 * @param string $mode  keyword|hybrid.
	 * @return array<int, float> Score by chunk id, best first.
	 */
	public static function rank( string $query, string $mode ): array {
		self::$last = array(
			'mode'    => $mode,
			'keyword' => self::engine(),
		);
		$embedder   = 'hybrid' === $mode ? Embeddings::current() : null;
		$large      = $embedder && Chunks::counts()['chunks'] > Index::SCAN_CEILING;
		// N1: a large hybrid site ranks keywords once, for the prefilter, and keeps its top TOP_K.
		$prefilter = $large ? self::keyword( $query, self::PREFILTER ) : null;
		$keyword   = null !== $prefilter ? array_slice( $prefilter, 0, self::TOP_K, true ) : self::keyword( $query, self::TOP_K );
		if ( 'hybrid' !== $mode ) {
			return $keyword;
		}
		if ( ! $embedder ) {
			self::$last['mode'] = 'keyword';
			return $keyword;
		}
		$out = $embedder->embed( array( $query ), 'query' );
		if ( is_wp_error( $out ) || empty( $out['vectors'][0] ) ) {
			self::$last['mode']        = 'keyword';
			self::$last['embed_error'] = is_wp_error( $out ) ? $out->get_error_code() : 'empty';
			return $keyword;
		}
		Embeddings::record_usage( $embedder, $out['usage'] );
		$vector = Vectors::normalize( $out['vectors'][0] );
		$only   = null;
		if ( null !== $prefilter ) {
			$only                    = array_keys( $prefilter );
			self::$last['prefilter'] = count( $only );
		}
		$semantic = self::vector( $vector, $embedder->embed_model(), $embedder->dims(), self::TOP_K, $only );
		return Vectors::rrf( array( $keyword, $semantic ) );
	}

	/**
	 * Keyword ranking.
	 *
	 * @param string $query Question.
	 * @param int    $limit Max results.
	 * @return array<int, float> Score by chunk id, best first.
	 */
	public static function keyword( string $query, int $limit ): array {
		unset( self::$last['fallback'], self::$last['fallback_bounded'] );
		$words = self::fulltext_words( $query );
		if ( '' === $words ) {
			return array();
		}
		if ( 'fulltext' === self::engine() ) {
			// D1: InnoDB FULLTEXT skips words under 3 characters (innodb_ft_min_token_size), so in
			// "Can I add JS?" or "AI?" the word that matters is lost. Such a question, and one
			// FULLTEXT finds nothing for, goes to BM25 instead (this question only).
			$short = self::has_short_term( $query );
			if ( ! $short ) {
				$hits = Chunks::fulltext( $words, $limit );
				if ( $hits ) {
					return $hits;
				}
			}
			self::$last['fallback'] = $short ? 'short_terms' : 'no_rows';
			// N1 (ARCH round 6): BM25 reads every chunk in PHP, and the visitor chooses when (a 1–2 letter
			// word, a made-up word). It runs over the whole table only up to the scan ceiling. Above it,
			// the short terms match titles (a title word starting with the term, ≤ 300 rows), merged
			// with FULLTEXT on the other terms, and BM25 ranks just those. When FULLTEXT finds nothing
			// for 3+ letter words, the answer stays nothing.
			if ( Chunks::counts()['chunks'] > Index::SCAN_CEILING ) {
				self::$last['fallback_bounded'] = true;
				if ( ! $short ) {
					return array();
				}
				$shorts = array_values( array_filter( array_unique( Retriever::terms( $query ) ), static fn( string $t ): bool => mb_strlen( $t ) < self::FULLTEXT_MIN ) );
				$long   = implode( ' ', array_filter( explode( ' ', $words ), static fn( string $w ): bool => mb_strlen( $w ) >= self::FULLTEXT_MIN ) );
				$ids    = array_merge( '' !== $long ? array_keys( Chunks::fulltext( $long, self::PREFILTER ) ) : array(), Chunks::title_prefix( $shorts, self::PREFILTER ) );
				return $ids ? self::bm25( $query, $limit, $ids ) : array();
			}
		}
		return self::bm25( $query, $limit );
	}

	/**
	 * Whether the question has a content word FULLTEXT cannot index (shorter than 3 characters,
	 * such as "AI", "WP" or "JS"). Stop words do not count. Pure.
	 *
	 * @param string $query Question.
	 */
	public static function has_short_term( string $query ): bool {
		foreach ( Retriever::terms( $query ) as $term ) {
			if ( mb_strlen( $term ) < self::FULLTEXT_MIN ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * The keyword engine: `fulltext` when the table has its FULLTEXT indexes, else `bm25`.
	 */
	public static function engine(): string {
		$engine = Schema::has_fulltext() ? 'fulltext' : 'bm25';
		/**
		 * Filters the keyword engine (fulltext|bm25). The evals compare both; tests that run inside a
		 * transaction use bm25 (InnoDB FULLTEXT sees rows only once they are committed).
		 *
		 * @param string $engine Engine.
		 */
		$engine = (string) \P21\Flareo\Hooks::filter( 'keyword_engine', $engine );
		return 'bm25' === $engine ? 'bm25' : ( Schema::has_fulltext() ? 'fulltext' : 'bm25' );
	}

	/**
	 * The words sent to FULLTEXT: content words of the question, each with its singular and plural
	 * (FULLTEXT matches whole words and does not stem). Pure.
	 *
	 * @param string $query Question.
	 */
	public static function fulltext_words( string $query ): string {
		preg_match_all( '/[\p{L}\p{N}][\p{L}\p{N}_\-]*/u', mb_strtolower( $query ), $m );
		$words = array();
		foreach ( $m[0] as $word ) {
			$stems = Retriever::terms( $word );
			if ( ! $stems ) {
				continue; // A stop word.
			}
			$words[] = $word;
			$words[] = $stems[0];
			if ( ! str_ends_with( $stems[0], 's' ) ) {
				$words[] = $stems[0] . 's';
			}
		}
		return implode( ' ', array_values( array_unique( $words ) ) );
	}

	/**
	 * BM25 in PHP (title ×3, heading ×2), one keyset pass: per chunk only the query terms' weighted
	 * frequencies and the length are kept. The fallback when the server has no InnoDB FULLTEXT.
	 *
	 * @param string     $query Question.
	 * @param int        $limit Max results.
	 * @param int[]|null $only  Only these chunk ids (N1: a large site's bounded fallback), or null for all.
	 * @return array<int, float>
	 */
	public static function bm25( string $query, int $limit, ?array $only = null ): array {
		$terms = array_values( array_unique( Retriever::terms( $query ) ) );
		if ( ! $terms ) {
			return array();
		}
		$wanted = array_flip( $terms );
		$hits   = array();
		$df     = array_fill_keys( $terms, 0 );
		$total  = 0;
		$n      = 0;
		Chunks::scan(
			static function ( array $rows ) use ( $wanted, &$hits, &$df, &$total, &$n ): void {
				foreach ( $rows as $row ) {
					++$n;
					$tf  = array();
					$len = 0;
					foreach ( array(
						array( (string) $row['title'], 3 ),
						array( (string) $row['heading'], 2 ),
						array( (string) $row['content'], 1 ),
					) as [ $field, $weight ] ) {
						foreach ( Retriever::terms( $field ) as $term ) {
							$len += $weight;
							if ( isset( $wanted[ $term ] ) ) {
								$tf[ $term ] = ( $tf[ $term ] ?? 0 ) + $weight;
							}
						}
					}
					$total += $len;
					if ( $tf ) {
						foreach ( array_keys( $tf ) as $term ) {
							++$df[ $term ];
						}
						$hits[ (int) $row['id'] ] = array( $tf, $len );
					}
				}
			},
			'id, title, heading, content',
			self::SCAN_BATCH,
			array(),
			$only
		);
		if ( ! $hits ) {
			return array();
		}
		$avgdl  = max( 1.0, $total / max( 1, $n ) );
		$scores = array();
		foreach ( $hits as $id => [ $tf, $len ] ) {
			$score = 0.0;
			foreach ( $tf as $term => $f ) {
				$idf    = log( 1 + ( $n - $df[ $term ] + 0.5 ) / ( $df[ $term ] + 0.5 ) );
				$score += $idf * ( $f * 2.2 ) / ( $f + 1.2 * ( 0.25 + 0.75 * $len / $avgdl ) );
			}
			$scores[ $id ] = $score;
		}
		arsort( $scores );
		return array_slice( $scores, 0, $limit, true );
	}

	/**
	 * Vector ranking: keyset batches, running top-k (S4). Memory: one batch of vectors plus k ids.
	 *
	 * @param float[]    $query Normalised query vector.
	 * @param string     $model Embedding model.
	 * @param int        $dims  Dimensions.
	 * @param int        $k     Results.
	 * @param int[]|null $only  Only these chunk ids (prefilter), or null for every chunk.
	 * @return array<int, float> Cosine by chunk id, best first.
	 */
	public static function vector( array $query, string $model, int $dims, int $k, ?array $only = null ): array {
		$heap = new \SplPriorityQueue();
		Chunks::scan(
			static function ( array $rows ) use ( $query, $heap, $k ): void {
				foreach ( $rows as $row ) {
					Vectors::keep_top( $heap, (int) $row['id'], Vectors::dot( $query, Vectors::unpack( (string) $row['vec'] ) ), $k );
				}
			},
			'id, vec',
			self::SCAN_BATCH,
			array(
				'model' => $model,
				'dims'  => $dims,
			),
			$only
		);
		return Vectors::drain( $heap );
	}

	/**
	 * The best chunks up to a token budget, from a ranking.
	 *
	 * @param array<int, float> $ranked Score by chunk id, best first.
	 * @param int               $budget Token budget.
	 * @return list<array<string, mixed>> Chunks in rank order, each with `score` and `rank`.
	 */
	public static function pick( array $ranked, int $budget ): array {
		$rows   = Chunks::get( array_keys( $ranked ) );
		$chosen = array();
		$used   = 0;
		$rank   = 0;
		foreach ( $ranked as $id => $score ) {
			++$rank;
			if ( ! isset( $rows[ $id ] ) ) {
				continue;
			}
			$tokens = (int) $rows[ $id ]['tokens'];
			if ( $used + $tokens > $budget ) {
				continue;
			}
			$used    += $tokens;
			$chosen[] = $rows[ $id ] + array(
				'score' => round( (float) $score, 4 ),
				'rank'  => $rank,
			);
		}
		return $chosen;
	}
}
