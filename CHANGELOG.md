# Changelog

## 2026-08-04

### Added

- Configurable assistant display name via `frontend/.env` (`VITE_ASSISTANT_NAME`) — used in the page header and the "Assistant:" message label. Defaults to `Assistant` if unset.
- Changing a conversation's system prompt now resets its active context: prior messages are flagged as summarized and the memory summary is cleared, so the new persona isn't anchored by turns written under the old one. The old messages stay visible in history behind a divider that reads "— system prompt changed, context reset —", distinct from the "— earlier context summarized —" divider used by normal auto-summarization.
- `npm run db:dump` (in `server/`) dumps the SQLite database to `server/data/dump.txt` via `sqlite3 .dump`. Run it from the host — `sqlite3` isn't installed inside the `assistant_server` container.

### Changed

- `MODEL` / `SYSTEM_PROMPT` in `server/.env` are now optional defaults instead of hard requirements. The server no longer crashes on boot if they're unset. A conversation created without an explicit model/system prompt (and no env default) simply starts blank; sending a message on it returns a `MISSING_CONFIG` error, and the frontend restores your typed draft and prompts you to set a model and system prompt instead of losing the message on a generic error.
