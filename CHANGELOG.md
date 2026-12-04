# Changelog

Flareo AI's history starts here. It is built on Sigma 0.2.5 by 21Press (github.com/21press/sigma, commit 8f62b45); Sigma's own changelog is in that repository. Flareo 0.5.0 and earlier were a different plugin (confetti effects); their code is in this repository's git history.

## 1.0.0-alpha.1 (not released)

**Flareo becomes Flareo AI**
- The confetti plugin is replaced by an AI chatbot: a chat box that answers visitors from the site's own content and a knowledge base, with links, and hands off to the team by email. The confetti effects, the Flares screen, the `[p21_flareo_flare]` shortcode and the effect settings are removed. Data saved by 0.5.0 stays in the database, unused; uninstalling with "Delete data on uninstall" on removes it too (the flares, their meta and the 0.5.0 options).
- Requires WordPress 6.9 and PHP 8.2 with the sodium extension.

**From Sigma 0.2.5, renamed**
- PHP namespace `P21\Flareo`; constants `P21_FLAREO_*` (wp-config constants too, for example `P21_FLAREO_ANTHROPIC_KEY`, `P21_FLAREO_DISABLED`); text domain `flareo`.
- Options, meta, cron hooks, filters and capabilities `p21_flareo_*` (capabilities `p21_flareo_view_logs`, `p21_flareo_reply`); tables `{prefix}p21_flareo_conversations`, `_messages`, `_counters`; knowledge post type `p21_flareo_entry`; schema version option `p21_flareo_schema_version` (0.5.0 used `p21_flareo_db_version` for something else).
- REST namespace `p21-flareo/v1`; admin pages `flareo`, `flareo-knowledge`, `flareo-conversations`; visitor token header `X-Flareo-Token`; widget element `<flareo-chat>`, CSS classes `flareo-*` and custom properties `--flareo-*`.
- Nothing is read or migrated from Sigma or Delta Assistant: no `sigma_*` / `delta_assistant_*` filters, constants, options or tables.
- The default bot name is "Assistant", so nothing on a visitor's screen names the plugin.

**Removed from Sigma**
- The Cloudflare IP ranges "Refresh" button: the ranges ship with the plugin and are refreshed for each release; the plugin never downloads them.
- The GitHub updater (WordPress.org guideline 8): Flareo AI updates from WordPress.org only.
- The switch-over from Delta Assistant, its notices and the old-name migrations (bot name, 0.1.7 / 0.1.8 settings, 0.1.6 key derivation).

**Added**
- Freemius (opt-in usage data, skippable; nothing is sent before the admin opts in), listed in readme.txt "External services". The opt-in screen says what is shared, that site content, AI keys and visitors' chats never are, and that there are no offers or marketing email.
- The Flareo AI brand: menu icon, default bot icon and avatar, WordPress.org icon and banners.
- SECURITY.md: report privately to hello@21press.com.
