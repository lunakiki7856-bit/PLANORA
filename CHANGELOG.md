# Changelog

## Audit and repair, 2026-12-22
- Fixed: creating a Dream Board dream always failed with a server error.
- Fixed: clearing the ZURI chat reset the daily limit, and parallel requests could exceed it (migration 005).
- Fixed: a repeated payment confirmation told the buyer it had failed; refunding one of two stacked purchases removed no time.
- Fixed: NUL characters and huge ids caused server errors; a dropped database connection could crash the server; a failed bot menu set-up stopped the bot.
- Fixed: the root `.env` was not loaded by the start scripts; production installs skipped the web build tool.
- Fixed: Back on a plan's edit sheet also left the plan; slow list answers could overwrite newer ones.
- Added: webhook mode, Render, Docker and CI files, API integration test.

## Final consolidated version (this release)

### Backend
- **Delete my data / Delete my account rewritten** (`services/privacy.js`, migration 004). Every user-owned table is now covered (previously savings, focus, Memory Lane, Dream Board, letters and photos survived "Delete my data"). One transaction, confirmation header required, deletion receipt, subscription warning. A test fails if a new table is not classified.
- **Payment ledger** (`payment_ledger`) that survives account deletion, with unmatched-payment recording, admin `/refund` and `/unmatched`, and refund bookkeeping.
- **Retention job** (hourly) for logs, stale unpaid orders, old receipts and chat overflow; ledger purge configurable (`0` really means keep).
- Login no longer writes to the database on every request. Second, per-user rate limit.
- Broadcasts run in the background, one at a time, with progress saved; admin API answers 202.
- Notifier: no overlapping passes, one failing user cannot stop the rest, starts even if the bot's start-up calls fail, does not "use up" a reminder when the bot is offline.
- Bot long-poll failures are caught and logged (previously an unhandled rejection could crash the process); graceful shutdown; `unhandledRejection` logged.
- Real calendar-date validation for plans, tasks and ZURI suggestions; stale custom category cleared; missing static asset returns 404 instead of the HTML page.
- Database TLS options (`DATABASE_SSL`, `DATABASE_CA_CERT`); admin and creator ids accept numbers only.

### ZURI
- Greets the verified creator at the start of a conversation only; plain-text replies (no Markdown symbols); larger answer ceiling for Amharic; one retry on busy/network errors; invalid suggested dates or categories are repaired instead of discarding the whole plan; honest fallback text; auth failures logged for the owner.
- `npm run zuri:check` real-AI smoke test.

### Frontend
- **Fixed: sheets stole keyboard focus on every parent re-render** (typing could close the phone keyboard). Back button (Telegram/Android) now closes an open sheet first. Bottom bar hides while typing. 
- Request timeouts (with fallback for old Android WebViews), stale-response guard, refresh after returning to the app, error boundary instead of a blank screen, favicon.
- Profile: precise English/Amharic explanation of what is deleted and kept; result screen; subscription warning shown before the app closes; account refreshed after data deletion.
- Focus Room: a finished session is recorded once; a session left over from a long absence is not counted as focus time.
- Smaller ZURI header avatar on narrow phones.

### Docs and config
- README rewritten (setup, deployment, privacy table, tests). `.env.example` no longer contains a personal admin id. AUDIT.md updated. Personal id removed from test fixtures.

## Earlier versions
See git history or earlier reports: V1 core app, V2 spaces and Telegram Stars, ZURI character, identity and memory.
