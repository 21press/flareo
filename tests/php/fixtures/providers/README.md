# Provider fixtures (W4)

Response bodies each adapter must parse, replayed by `tests/php/unit/includes/ai/class-provider-fixtures-test.php`.

The files are shaped from each provider's API reference (Gemini `generateContent` / `streamGenerateContent?alt=sse`, OpenAI Chat Completions as served by OpenRouter, Mistral and Ollama, and Anthropic Messages). They were **not** recorded from live calls: there were no test keys when they were written.

The nightly job (`.github/workflows/nightly-providers.yml`, `scripts/provider-smoke.php`) makes one capped real call per provider when keys are configured as repository secrets; when its output shows a shape these fixtures miss, update them by hand from that run.
