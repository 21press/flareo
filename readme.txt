=== Flareo AI – Chatbot & Knowledge Base ===
Contributors: 21press, lushkant
Tags: chatbot, ai, knowledge base, customer support, faq
Requires at least: 6.9
Tested up to: 7.1
Requires PHP: 8.2
Stable tag: 1.0.0-alpha.1
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

A chat box for your site: AI answers drawn only from your own content and knowledge base, and a message to your team when a visitor wants a person.

== Description ==

Flareo AI adds a chat box to your site. Visitors ask a question and get an answer from an AI that reads only your own content: the post types you choose (docs, pages, anything public) and a knowledge base of notes you write in Markdown. Answers link to the pages they come from. When the answer isn't in your content, or the visitor asks for a person, they can send a message to your team, which arrives by email.

**Flareo used to be a confetti plugin.** From version 1.0.0 it is an AI chatbot, and the confetti effects are gone. See the changelog.

* Answers come only from your content, with links. A visitor can't talk the AI into other topics or out of its rules.
* A knowledge base: prices, policies and how-tos that your public pages don't cover. It has no page on your site, but every Active entry is sent to your AI provider with every question and the bot can share it with visitors, so keep anything private out of it.
* Works with Anthropic or OpenAI, with your own API key, stored encrypted. Flareo AI has no server or account of its own.
* Editable instructions for the bot's tone and scope, with a live preview.
* Handoff to your team by email, through your own SMTP server or WordPress's mail.
* Built-in limits against abuse and runaway costs, and optional Cloudflare Turnstile on the contact form.
* Conversations in wp-admin, deleted automatically after the period you set. Works with WordPress's privacy export and erase tools.
* Light: nothing loads on a page until the chat box shows, and the chat box itself is about 7 KB (gzip) until a visitor opens it.

Flareo AI is free, with no paid version. You pay your AI provider for the questions answered (usually a fraction of a cent each; Settings shows this month's usage and an estimate).

This is an alpha release: test it on a staging site first.

= Source code =

The full source, including the TypeScript of the admin screens and the chat box that build into the `build/` folder, is at https://github.com/21press/flareo. Run `npm install && npm run build` to rebuild them; see CONTRIBUTING.md in the repository.

= Security =

Please report security issues privately to hello@21press.com, not in the support forum or a public GitHub issue. See SECURITY.md in the repository: https://github.com/21press/flareo/blob/main/SECURITY.md

== Installation ==

1. In wp-admin, go to Plugins → Add New Plugin, search for "Flareo AI", then Install and Activate. Or upload the plugin zip under Plugins → Add New Plugin → Upload Plugin.
2. Open Flareo AI → Settings and follow the setup: add your AI provider's API key, choose what the bot answers from, set the support email, then show the chat box.
3. A new install shows the chat box to administrators only, so you can try it first. Switch "Show to admins only" off when you're ready.

Needs WordPress 6.9 or later and PHP 8.2 or later with the sodium extension (part of PHP since 7.2; almost every host has it).

== Frequently Asked Questions ==

= What happened to the confetti? =

Flareo 0.5.0 and earlier added confetti effects. Version 1.0.0 replaces them with an AI chatbot: the effects, their shortcode and the Flares screen are removed. Your old flares stay in the database untouched but are no longer used. If you want the confetti, keep version 0.5.0 (Advanced View on this page lists older versions).

= Does Flareo AI send my content to the AI provider? =

The parts of your chosen content that match the question, all of your Active knowledge entries, and the instructions. See "External services" below.

= Can I use it without an API key? =

The chat box needs an AI provider for answers. Without one, visitors can still send a message to your team.

= Is Flareo AI translated? =

It's ready for translation (text domain `flareo`, template `languages/flareo.pot`): the settings screens and the chat box follow the site's language once a translation is installed.

= Does Flareo AI collect usage data? =

Only if you agree. After activation, a screen asks whether you want to share basic usage data with 21Press through Freemius. You can skip it, and nothing is sent unless you opt in. See "External services".

== External services ==

Flareo AI connects to the services below, only for the features described. It never sends a visitor's name or email address to any of them. Until you add an AI provider's key or opt in to usage data, it sends nothing anywhere.

= Anthropic =

Used when Anthropic is the AI provider chosen in Settings. When a visitor asks a question, the site sends to https://api.anthropic.com: the question and the recent turns of that chat, the instructions, the matching excerpts of your chosen content, all of your Active knowledge entries (with every question), your site's name and address, the page the visitor is on, and today's date. When your content is rebuilt, the site also sends it to Anthropic's free token-counting endpoint to measure its size. Your API key authenticates the requests.
Terms: https://www.anthropic.com/legal/commercial-terms
Privacy: https://www.anthropic.com/legal/privacy

= OpenAI =

Used when OpenAI is the AI provider chosen in Settings. When a visitor asks a question, the site sends the same information as above to https://api.openai.com.
Search embeddings: when OpenAI is the chat provider (or chosen under "Embeddings" in Settings) and your content is larger than the context budget, the site sends each section of your chosen content (its page title, heading and text) to OpenAI's embeddings endpoint once, and again when that section changes, in the background; with every question it also sends the question (and the visitor's previous question) to turn it into a search vector. Choose "None" under Embeddings to search by keywords only and send nothing for search.
Terms: https://openai.com/policies/business-terms
Privacy: https://openai.com/policies/privacy-policy

= Google Gemini API =

Used for search embeddings only when Google is chosen under "Embeddings" in Settings: the site sends each section of your chosen content (its page title, heading and text) and, with every question, the question (and the visitor's previous question) to https://generativelanguage.googleapis.com, as described for OpenAI above. Your Google API key authenticates the requests.
Terms: https://ai.google.dev/gemini-api/terms
Privacy: https://policies.google.com/privacy

= Cloudflare Turnstile =

Turnstile is used only when you turn on Spam protection (off by default): the visitor's browser loads Cloudflare's Turnstile script from challenges.cloudflare.com when the contact form (or a check) needs it, and the site sends the resulting token, your Turnstile secret key and the visitor's IP address to Cloudflare's siteverify service to check it. "Test keys" in Settings sends your secret key with a dummy token. Note for plugin reviewers: Plugin Check reports the siteverify address as offloaded content; it is Cloudflare's server-side token check, called only when Spam protection is on, not a hosted file. Cloudflare's IP ranges (used to read the visitor's IP behind Cloudflare) ship with the plugin; it never downloads them.
Terms: https://www.cloudflare.com/website-terms/
Privacy: https://www.cloudflare.com/privacypolicy/ and, for Turnstile, https://www.cloudflare.com/turnstile-privacy-policy/

= Freemius =

Freemius (https://freemius.com) handles the optional usage data. After activation, an opt-in screen asks the admin to share it; the admin can skip it. Only after the admin opts in, the site sends to Freemius: the site's address and title, WordPress, PHP and plugin versions, the site language, the admin's name and email address, the plugin's activation, deactivation and uninstall events (with the reason, if the admin gives one) and, unless the admin unticks it on the opt-in screen, the list of installed plugins and themes (names, versions, active or not). Nothing is sent before the opt-in or after you skip it. You can opt out at any time from the Plugins screen.
Terms: https://freemius.com/terms/
Privacy: https://freemius.com/privacy/

= Gravatar =

When you add team members to the chat box and a member has not chosen a picture, the site asks Gravatar for that member's avatar (WordPress sends a hash of the member's email address) and keeps a local copy, which is what visitors see. Visitors' browsers never contact Gravatar. Turn off team avatars in Settings to skip this.
Terms: https://automattic.com/tos/
Privacy: https://automattic.com/privacy/

= Speech recognition (the visitor's browser) =

Used when Voice input is on (Settings → AI agent → Voice input; on by default) and the visitor's browser supports it (Chrome, Edge and Safari, not Firefox). When a visitor taps the microphone in the AI chat, the browser itself turns their speech into text with the Web Speech API. Depending on the browser, the audio is processed on the device or sent to the browser maker's speech service (Google for Chrome, Microsoft for Edge, Apple for Safari). Flareo AI and your site never receive the audio; only the text the visitor chooses to send reaches your AI provider, like typed text. Turn Voice input off to remove the microphone.
Privacy: https://www.google.com/chrome/privacy/, https://www.microsoft.com/en-us/privacy/privacystatement and https://www.apple.com/legal/privacy/

== Privacy ==

Flareo AI stores chats in your database (its own tables, `{prefix}p21_flareo_*`) and deletes them after the retention period in Settings (90 days by default). It records the visitor's name and email only when they send a message to your team. Visitor IP addresses are never stored: rate limits use a hash with a salt that changes every day. The WordPress privacy tools (Tools → Export and Erase Personal Data) include Flareo AI's chats.

Uninstalling always removes the saved API keys, the capabilities and the scheduled jobs. The chats, knowledge entries and settings are removed too when "Delete data on uninstall" is on in Settings.

== Changelog ==

= 1.0.0-alpha.1 =
Flareo is now Flareo AI, an AI chatbot. This is a different plugin from 0.5.0.

* Removed: the confetti effects, the Flares screen, the `[p21_flareo_flare]` shortcode and the effect settings. Flares saved by 0.5.0 stay in the database but are no longer used.
* New: a chat box that answers visitors from your own content and knowledge base with Anthropic or OpenAI (your own API key), with links to the pages it used.
* New: a knowledge base of Markdown notes, a conversations log, and a handoff to your team by email.
* New: rate limits, optional Cloudflare Turnstile, privacy export and erase, and automatic deletion of old chats.
* Requires WordPress 6.9 and PHP 8.2 (0.5.0 needed WordPress 6.0 and PHP 8.0).
* Built on the code of Sigma 0.2.5 by 21Press (https://github.com/21press/sigma), renamed for Flareo AI.

= 0.5.0 =
* Patch release

= 0.4.0 =
* Prepare for first release at wp.org

= 0.3.0 =
* Fix wp.org reported issues

= 0.2.0 =
* Fix wp.org reported issues

= 0.1.0 =
* Initial release

== Upgrade Notice ==

= 1.0.0-alpha.1 =
Flareo becomes an AI chatbot and the confetti effects are removed. Keep 0.5.0 if you need the confetti.
