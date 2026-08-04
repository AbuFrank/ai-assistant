# Changelog

## 2026-08-04

### Added

- Configurable assistant display name via `frontend/.env` (`VITE_ASSISTANT_NAME`) — used in the page header and the "Assistant:" message label. Defaults to `Assistant` if unset.
- Changing a conversation's system prompt now resets its active context: prior messages are flagged as summarized and the memory summary is cleared, so the new persona isn't anchored by turns written under the old one. The old messages stay visible in history behind a divider that reads "— system prompt changed, context reset —", distinct from the "— earlier context summarized —" divider used by normal auto-summarization.
- `npm run db:dump` (in `server/`) dumps the SQLite database to `server/data/dump.txt` via `sqlite3 .dump`. Run it from the host — `sqlite3` isn't installed inside the `assistant_server` container.
- Per-conversation `num_ctx` (context window, in tokens), editable in the UI alongside model and system prompt. Bounded by new `DEFAULT_NUM_CTX`/`MAX_NUM_CTX` guardrails in `server/.env` so a conversation can't be configured to overrun the GPU's VRAM. `GET /models` now also returns `numCtxLimits` (`min`/`max`/`default`) so the UI can enforce the same bounds client-side.
- `PATCH /conversations/:id` now logs a diff of whatever changed (model/name/system prompt/num_ctx) immediately as `Conversation <id> updated ==>  ...`, instead of only surfacing on the conversation's next message.
- `scripts/check-models.sh` — loads every model `ollama list` knows about (one at a time) and reports pass/fail plus the `ollama ps` GPU/CPU split for each, to catch load failures (e.g. an architecture too new for the running Ollama version) across the whole library at once instead of one model at a time.

### Changed

- `MODEL` / `SYSTEM_PROMPT` in `server/.env` are now optional defaults instead of hard requirements. The server no longer crashes on boot if they're unset. A conversation created without an explicit model/system prompt (and no env default) simply starts blank; sending a message on it returns a `MISSING_CONFIG` error, and the frontend restores your typed draft and prompts you to set a model and system prompt instead of losing the message on a generic error.
- The auto-summarization char budget (`CONTEXT_CHAR_BUDGET`) is now also capped to 75% of a conversation's own `num_ctx`, so a conversation with a small context size summarizes before overflowing rather than relying solely on the global setting.
- Bumped `server/.env` defaults for a 32GB-class GPU: `CONTEXT_CHAR_BUDGET` 24000 → 393216, `DEFAULT_NUM_CTX` → 32768 tokens, `MAX_NUM_CTX` → 131072 tokens. Sizing rationale and per-model VRAM measurements behind these numbers are in `VRAM_FINDINGS.md` (gitignored, local-only).
- Upgraded the `ollama_assistant` image (Ollama 0.18.0 → 0.32.5) — the `:latest` tag doesn't auto-update, so it had drifted ~5 months stale.

### Fixed

- `num_ctx` is now actually sent to Ollama on every `/api/chat` call. Previously it was never set, so every model silently used Ollama's own default context window (2048–4096 tokens) regardless of how `CONTEXT_CHAR_BUDGET` was configured.
