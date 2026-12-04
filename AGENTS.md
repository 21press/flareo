# Rules for contributors and coding agents

Build and test rules for this repository. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to send a change.

## Code
- PHP 8.2+, WordPress 6.9+, `declare( strict_types=1 )`, namespace `P21\Flareo`, text domain `flareo` (the wp.org slug). WordPress Coding Standards (`npm run lint:php`). The main file stays `flareo.php`.
- Admin app: React + Vite + TypeScript in `apps/admin`, using WordPress's own React (`wp-element`). Visitor widget: TypeScript, shadow DOM, in `apps/widget`, nothing heavier than Preact; `widget.js` stays under 8 KB gzip.
- Only `includes/conversations/class-repository.php` (conversations, messages, counters, usage) and `includes/knowledge/class-chunks.php` (the knowledge index) touch the plugin's tables. Long jobs run in Action Scheduler (bundled), never inside a visitor's or an admin's request.
- Model output is never put into `innerHTML`; it is rendered as text or through the safe Markdown renderer.
- Sanitize input, escape output, check capabilities and verify nonces on every write. Use WordPress APIs before custom code.
- Everything is prefixed: options, meta, cron hooks, filters and capabilities `p21_flareo_*`, tables `{prefix}p21_flareo_*`, post type `p21_flareo_entry`, REST `p21-flareo/v1`, constants `P21_FLAREO_*`, CSS custom properties and classes `--flareo-*` / `flareo-*`. Tables change only by additive migrations (`Schema::VERSION`).
- WordPress.org rules (PLAN §9a) are a release gate: no updater or code from other servers, no remote JS/CSS/fonts except a documented service (Turnstile), no outside request until the admin connects a provider or opts in, every external service listed in readme.txt "External services". Run Plugin Check before every release.

## Tests
- `npm test` (PHP unit), `npm run test:int` (WordPress integration, Docker via wp-env) or `npm run test:int:local` (a local MySQL; see `tests/bin/int-local.mjs`).
- `npm --prefix apps/widget test` and the admin Playwright tests (`apps/admin`).
- Every change comes with tests. A change to the REST API, the stored data or the security rules needs a test that pins it.

## Security
- Report vulnerabilities privately: see [SECURITY.md](SECURITY.md).

## Git
- `main` is what is live on WordPress.org. `flareo-ai` is the integration branch: work on a branch and open a pull request into `flareo-ai`; another person reviews it. `main` gets `flareo-ai` only at a stable release, with the owner's OK.
- Releases: only a plain `X.Y.Z` tag deploys to WordPress.org (`deploy-to-wpdotorg.yml`, pinned by `npm run check:workflows`). Alphas, betas and release candidates never get a deploy tag; they ship as the CI build artifact. Before a stable release, run `npm run cloudflare-ips` (the bundled Cloudflare ranges; the plugin never downloads them) and `npm run release`.
- Never commit API keys, tokens, `.env` files or `wp-config.php`. Never put a key in an issue, a pull request or a log.
- Tests never send email to real addresses; use a mail catcher.
