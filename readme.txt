=== Flareo AI – Chatbot & Knowledge Base ===
Contributors: analogwp, lushkant
Tags: chatbot, ai-chatbot, knowledge-base, ai, customer-support
Requires at least: 6.9
Tested up to: 7.1
Requires PHP: 8.2
Stable tag: 1.0.0-rc.2
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Free AI chatbot that answers visitors from your own pages and links its sources. Runs on your own AI key. Free forever.

== Description ==

Your visitors keep asking the same questions. The answers are already on your site: on a shipping page, a pricing page or an old blog post. Flareo AI finds them.

Flareo AI adds a chat window to your site. A visitor asks a question, and Flareo AI looks through the pages you chose, writes a short answer, and links the pages it used. When it can't help, the visitor can email you from the chat.

Flareo AI is free forever. Every feature is in this plugin, and there will never be a paid or Pro version, a locked feature, or an account with us. It runs on your own key from the AI provider you pick, and you pay that provider directly for what you use.

= What it does =

* **Answers from your content.** Pick the post types it reads (pages, posts, any public custom post type) and add knowledge entries for answers that have no page on your site. The bot can share what's in an entry, so keep secrets out of it.
* **Shows its sources.** Each answer links the pages it used, so visitors can check and read more.
* **Hands off to you.** When the bot can't help, the visitor can send the question to your team by email.
* **Finds the right page.** Keyword search works with any provider. When your provider offers embeddings, Flareo AI adds meaning-based search on top. Small sites can send all their content at once.
* **Stays current.** Edit a page and its knowledge updates.
* **Fits your site.** Popup, inline or fullscreen. Add it with the Flareo Chat block or the `[p21_flareo_chat]` shortcode. Light, dark or automatic, in your own brand colour.
* **Keeps costs in check.** Per-visitor rate limits, a site-wide hourly cap, an optional monthly spending cap, and optional Cloudflare Turnstile against bots.
* **Shows what people ask.** Read conversations and see daily usage in your dashboard.

= Your key, your provider =

Flareo AI works with Anthropic, OpenAI and Google, and with any service that offers an OpenAI-compatible API, such as OpenRouter, Mistral or a model running on your own server with Ollama or LM Studio. Bring a key from one of them. You can switch providers later, and your knowledge stays.

= Private by default =

* Flareo AI makes no outside requests until you connect a provider.
* API keys you enter in Flareo AI are stored encrypted in your database.
* Conversations stay in your database. Visitor IP addresses are stored as hashes, and old conversations can be deleted automatically.
* Works with the WordPress personal data export and erase tools.
* A "Powered by Flareo AI" link is off unless you turn it on.

= Light on your pages =

Pages without the chat load nothing from Flareo AI. Where the chat is on, a small loader comes first, and the chat window loads only when a visitor opens it.

= Requirements =

* WordPress 6.9 or later
* PHP 8.2 or later with the sodium extension (included in most PHP 8 builds)
* An account and API key with a supported AI provider

= Source code =

The full source, including the TypeScript of the admin screens, the chat window and the block that build into the `build/` folder, is at https://github.com/analogwp/flareo. Run `npm install && npm run build` to rebuild them; see CONTRIBUTING.md in the repository. Bundled libraries and their licences are listed in THIRD-PARTY-NOTICES.txt.

= Security =

Please report security issues privately to hello@analogwp.com, not in the support forum or a public GitHub issue. See SECURITY.md in the repository: https://github.com/analogwp/flareo/blob/main/SECURITY.md

== Installation ==

1. In wp-admin, go to Plugins → Add New Plugin, search for "Flareo AI", then Install and Activate. Or upload the plugin zip under Plugins → Add New Plugin → Upload Plugin.
2. Open Flareo AI → Settings and follow the setup: connect your AI provider, choose what the bot answers from, set the support email, then show the chat.
3. A new install shows the chat to administrators only, so you can try it first. Switch "Show to admins only" off when you're ready.

== Frequently Asked Questions ==

= Is Flareo AI really free? =

Yes, and it will stay free. Every feature is in this plugin, nothing is locked, and there will never be a paid or Pro version or an account with us. The only cost is what your AI provider charges for the questions your visitors ask.

= Do I need an API key? =

Yes, unless you run a model on your own server with Ollama or LM Studio. Create an account with Anthropic, OpenAI, Google or an OpenAI-compatible service, make an API key, and paste it into Flareo AI → Settings. On WordPress 7.0 and later, a key saved in Settings → Connectors works too. Flareo AI sends your visitors' questions straight from your site to that provider. Without a provider, visitors can still email your team from the chat.

= How much will the AI provider charge me? =

That depends on the provider, the model and how many questions you get. Smaller models usually cost a fraction of a cent per answer. Flareo AI shows your daily usage and an estimated cost, and you can set a monthly spending cap and limits per visitor so costs can't run away.

= Which content does the chatbot read? =

Only what you choose: the post types you tick in Knowledge, plus the knowledge entries you write. It doesn't browse the web.

= Can the chatbot make things up? =

Any AI model can be wrong. Flareo AI tells the model to answer from your pages and to link the ones it used, so visitors can check. A note under the chat says that AI answers can be wrong.

= What happens when the chatbot can't answer? =

The visitor can send their question to your team by email from the chat window. You choose the address in the settings.

= Does it work if my provider has no embeddings, like Anthropic? =

Yes. Flareo AI always has keyword search, and small sites can send all their content with each question. Embeddings add meaning-based search when your provider offers them.

= Will it slow down my site? =

Pages without the chat load nothing from Flareo AI. Where the chat is on, a small loader comes first, and the rest loads only when a visitor opens the chat.

= Where are conversations stored? =

In your own WordPress database. Flareo AI has no server of its own. Only the AI provider you connect sees the questions, to write the answers.

= Is Flareo AI translated? =

It's ready for translation (text domain `flareo`): the settings screens and the chat follow the site's language once a translation is installed.

= Where can I get help? =

Ask in the Flareo AI support forum here on WordPress.org: https://wordpress.org/support/plugin/flareo/. Report security issues privately to hello@analogwp.com instead, never in the forum.

= Does Flareo AI collect usage data? =

Only if you agree. After activation, a screen asks whether you want to share basic usage data with AnalogWP through Freemius. You can skip it, and nothing is sent unless you opt in. If you opt in, AnalogWP may also email you about Flareo AI updates, tips and offers. See "External services".

= What happened to the confetti effects? =

Flareo used to add confetti and celebration effects. Version 1.0.0 turns Flareo into Flareo AI, a chatbot, and removes the effects. If you need them, stay on version 0.5.0 (Advanced View on this page lists older versions).

== External services ==

Flareo AI connects to the services below, only for the features described. It never sends a visitor's name or email address to any of them. Until you connect an AI provider (or one is already connected in Settings → Connectors) and choose what the bot answers from, or opt in to usage data, it sends nothing anywhere. "Test connection" and "Refresh models" in Settings each send one request to the provider, only when you click them.

= Anthropic =

Used when Anthropic is the AI provider chosen in Settings. When a visitor asks a question, the site sends to https://api.anthropic.com: the question and the recent turns of that chat, the instructions, the matching excerpts of your chosen content (or all of it, when it is small enough), all of your Active knowledge entries (with every question), your site's name and address, the page the visitor is on, and today's date. When your content is rebuilt and is close to the size limit, the site also sends it to Anthropic's free token-counting endpoint to measure it. Your API key authenticates the requests. Anthropic has no embeddings service, so with Anthropic alone search is by keywords.
Terms: https://www.anthropic.com/legal/commercial-terms
Privacy: https://www.anthropic.com/legal/privacy

= OpenAI =

Used when OpenAI is the AI provider chosen in Settings. When a visitor asks a question, the site sends the same information as above to https://api.openai.com.
Search embeddings: when OpenAI is the chat provider (or chosen under "Embeddings" in Settings) and your content is larger than the context budget, the site sends each section of your chosen content (its page title, heading and text) to OpenAI's embeddings endpoint once, and again when that section changes, in the background; with every question it also sends the question (and the visitor's previous question) to turn it into a search vector. Choose "None" under Embeddings to search by keywords only and send nothing for search.
Terms: https://openai.com/policies/business-terms
Privacy: https://openai.com/policies/privacy-policy

= Google Gemini API =

Used when Google is the AI provider chosen in Settings: with every question, the site sends the same information as above to https://generativelanguage.googleapis.com. Also used for search embeddings when Google is the chat provider or is chosen under "Embeddings": the sections of your chosen content and, with every question, the question, as described for OpenAI above. Your Google API key authenticates the requests; it is sent in a request header, never in the address.
Terms: https://developers.google.com/terms and https://ai.google.dev/gemini-api/terms
Privacy: https://policies.google.com/privacy

= OpenAI-compatible services =

Used when "OpenAI-compatible" is the AI provider chosen in Settings. The site sends the same information as above to the address you enter there, and nowhere else. The presets fill in these addresses: OpenRouter (https://openrouter.ai/api/v1, terms https://openrouter.ai/terms, privacy https://openrouter.ai/privacy), Mistral (https://api.mistral.ai/v1, terms https://legal.mistral.ai/terms, privacy https://legal.mistral.ai/terms/privacy-policy), xAI (https://api.x.ai/v1, terms https://x.ai/legal/terms-of-service, privacy https://x.ai/legal/privacy-policy) and Perplexity (https://api.perplexity.ai, terms https://www.perplexity.ai/hub/legal/perplexity-api-terms-of-service, privacy https://www.perplexity.ai/hub/legal/privacy-policy). For Azure OpenAI, it is your own Azure resource (privacy: https://www.microsoft.com/en-us/privacy/privacystatement). For Ollama and LM Studio, it is a server on the machine that runs your site, so nothing leaves it. If you also choose this service under "Embeddings", the sections of your content and the questions go to the same address for search. "Refresh models" in Settings asks the service for its model list, only when you click it.

= WordPress Connectors =

Not an outside service. On WordPress 7.0 and later, if you have saved an AI provider's key in Settings → Connectors and have not entered one in Flareo AI, Flareo AI uses that key when it calls the provider. It reads the key where WordPress keeps it, each time, and never copies it.

= Cloudflare Turnstile =

Turnstile is used only when you turn on Spam protection (off by default): the visitor's browser loads Cloudflare's Turnstile script from challenges.cloudflare.com when the contact form (or a check) needs it, and the site sends the resulting token, your Turnstile secret key and the visitor's IP address to Cloudflare's siteverify service to check it. "Test keys" in Settings sends your secret key with a dummy token. Note for plugin reviewers: Plugin Check reports the siteverify address as offloaded content; it is Cloudflare's server-side token check, called only when Spam protection is on, not a hosted file. Cloudflare's IP ranges (used to read the visitor's IP behind Cloudflare) ship with the plugin; it never downloads them.
Terms: https://www.cloudflare.com/website-terms/
Privacy: https://www.cloudflare.com/privacypolicy/ and, for Turnstile, https://www.cloudflare.com/turnstile-privacy-policy/

= Freemius =

Freemius (https://freemius.com) handles the optional usage data. After activation, an opt-in screen asks the admin to share it; the admin can skip it. Only after the admin opts in, the site sends to Freemius: the site's address and title, WordPress, PHP and plugin versions, the site language, the admin's name and email address, the plugin's activation, deactivation and uninstall events (with the reason, if the admin gives one) and, unless the admin unticks it on the opt-in screen, the list of installed plugins and themes (names, versions, active or not). Freemius also lets AnalogWP email admins who opted in about Flareo AI updates, tips and offers. Nothing is sent before the opt-in or after you skip it. You can opt out at any time from the Plugins screen.
Terms: https://freemius.com/terms/
Privacy: https://freemius.com/privacy/

= Gravatar =

When you add team members to the chat box and a member has not chosen a picture, the site asks Gravatar for that member's avatar (WordPress sends a hash of the member's email address) and keeps a local copy, which is what visitors see. Visitors' browsers never contact Gravatar. Turn off team avatars in Settings to skip this.
Terms: https://automattic.com/tos/
Privacy: https://automattic.com/privacy/

= Speech recognition (the visitor's browser) =

Used when Voice input is on (Settings → Chatbot → Voice input; on by default) and the visitor's browser supports it (Chrome, Edge and Safari, not Firefox). When a visitor taps the microphone in the AI chat, the browser itself turns their speech into text with the Web Speech API. Depending on the browser, the audio is processed on the device or sent to the browser maker's speech service (Google for Chrome, Microsoft for Edge, Apple for Safari). Flareo AI and your site never receive the audio; only the text the visitor chooses to send reaches your AI provider, like typed text. Turn Voice input off to remove the microphone.
Privacy: https://www.google.com/chrome/privacy/, https://www.microsoft.com/en-us/privacy/privacystatement and https://www.apple.com/legal/privacy/

== Privacy ==

Flareo AI stores chats in your database (its own tables, `{prefix}p21_flareo_*`) and deletes them after the retention period in Settings (90 days by default). It records the visitor's name and email only when they send a message to your team. Visitor IP addresses are never stored: rate limits use a hash with a salt that changes every day. The WordPress privacy tools (Tools → Export and Erase Personal Data) include Flareo AI's chats.

Uninstalling always removes the saved API keys, the capabilities and the scheduled jobs. The chats, knowledge entries and settings are removed too when "Delete data on uninstall" is on in Settings.

== Screenshots ==

1. A visitor's answer with the pages it came from.
2. Settings: connect your AI provider.
3. Knowledge: choose what the chatbot reads.
4. The chat box in light and dark, in your brand colour.
5. Conversations and daily usage.

== Changelog ==

= 1.0.0 =
* Flareo is now Flareo AI: an AI chatbot that answers visitors from your site's pages and links its sources.
* Removed: the confetti and celebration effects from 0.5.x. They are no longer part of this plugin.
* New: chat in popup, inline or fullscreen, with the Flareo Chat block and the [p21_flareo_chat] shortcode.
* New: knowledge from your post types and knowledge entries, with keyword search and, where your provider supports it, embeddings.
* New: works with Anthropic, OpenAI, Google and OpenAI-compatible providers, using your own key.
* New: email hand-off, visitor limits, a monthly spending cap, conversation history and a usage dashboard.
* Now requires WordPress 6.9 and PHP 8.2.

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

= 1.0.0 =
Flareo becomes Flareo AI, a chatbot. The confetti effects are removed. Stay on 0.5.0 if you need them. Requires WordPress 6.9 and PHP 8.2.
