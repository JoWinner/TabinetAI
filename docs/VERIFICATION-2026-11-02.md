# DeepSeek response truncation — 2026-11-02

The API adapter imposed 3,500 output tokens on compatible endpoints and 5,000 on Responses endpoints when no limit was supplied. Master planning also supplied an internal 16,384-token ceiling. These optional defaults are removed; explicit per-request overrides remain supported. Anthropic retains its required max_tokens field. DeepSeek thinking remains enabled according to its provider default.

DeepSeek documents thinking enabled by default and a default 64K output allowance in thinking mode. The old 3,500-token request ceiling is a likely cause of the reported incomplete-answer errors, but the user's actual finish_reason was not logged. The former generic error also combined length and content filtering. Errors now distinguish length, content_filter, insufficient_system_resource and aborted for streaming and ordinary JSON responses.

The focused offline provider fixture passed: optional ceilings absent, explicit overrides preserved, DeepSeek-style reasoning chunks excluded from action JSON, and incomplete responses rejected without automatic replay. No live provider requests or stored credentials were used. Existing three-format streaming, usage, image transport, cancellation and transport-retry checks also passed in that fixture.

Run: node scripts/provider-check.cjs. Build: npm run build:app. Restart the development app before retrying unfinished Minions.

Sources: https://api-docs.deepseek.com/guides/thinking_mode/ and https://api-docs.deepseek.com/api/create-chat-completion/.

## Follow-up: cumulative stream-byte ceiling

The next reported error, "AI response exceeded its limit.", comes from a separate 2,000,000-byte cumulative transport cap, shared by HTTP streaming and Codex JSONL. That counter included hidden reasoning and repeated SSE/JSON envelopes, rather than just the returned action JSON. A focused regression reproduced the exact error using a valid DeepSeek-style stream above 2 MB ending in tiny valid JSON.

Streaming now discards completed frames without a cumulative wire-byte budget. Individual pending messages and final text remain bounded at 32 MiB to avoid unbounded parser buffers. The focused provider fixture passes after this change. No API key or private reasoning text is logged.

A live verification helper runs in an isolated temporary Electron profile and uses only the selected saved DeepSeek credential, still encrypted on disk. It refuses other endpoints, sends only synthetic test data, and records status, byte counts and usage. Live verification is pending access to the user's saved DeepSeek connection; the available Development profile still reports Codex and contains no provider keys.

## Live DeepSeek verification completed

On 2026-11-02, one actual request through the production `reason()` adapter to `https://api.deepseek.com/chat/completions` with `deepseek-flash` returned HTTP 200 and parsed JSON containing ten decisions with distinct worker IDs. Duration: 3,896 ms. Usage: 643 input tokens and 468 output tokens. Transport: 147,651 bytes. No max_tokens field was sent. This verifies the provider round trip; it is not a full ten-browser workflow test.

The saved app credential was unavailable to these tools. The owner supplied a temporary local key file instead. The helper deleted it immediately after reading, used it only for the official DeepSeek endpoint, and retained no key in its output or temporary settings. Deletion was confirmed after the request. Evidence: `output/deepseek-live/batch.json`.

The modal change was reverted at the owner's request. The final build includes the original dialog styling. Build and focused provider fixtures passed. The valid-stream-over-2-MB regression reproduces the exact former byte-limit error and passes with incremental streaming.
