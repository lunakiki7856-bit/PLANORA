# PLANORA audit (final consolidated version)

## Update 2026-12-22 (read this first; it supersedes the older notes below where they differ)

**Run here:** real server code over HTTP against PostgreSQL 16 (22 scenarios), webhook mode (6 checks), 55 project tests including the database tests, 21 browser checks. Migrations 001-005 apply.
**Stand-ins used:** `pg`, `grammy`, `helmet`, `express-rate-limit` and `dotenv` were replaced by small test stubs, Express 5 ran instead of 4, and the web app was built with esbuild and React 19 instead of Vite and React 18 (package installs were not possible).
**Still needs live:** `npm install` + `npm run build` with the real libraries (the GitHub CI workflow does this), real Telegram, real Stars payments, real ZURI answers, Docker and Render deployment.
**Still open:** limits on savings goals, dream boards, letters and uploads can be exceeded slightly by simultaneous requests; no lock file is committed (run `npm install` once and commit `package-lock.json`); a payment that fails to save in polling mode is logged but not redelivered (webhook mode retries).

**Status words.** *Run here*: executed in the build sandbox. *Static*: read and reviewed, never executed. *Needs live*: requires PostgreSQL, Telegram, an AI key or a real phone, none of which the build sandbox had (it also had no npm registry, so Vite, React 18, Express, pg and grammY were never installed or run here).

## 1. What was verified

| Check | Result |
|---|---|
| Server unit tests (`npm test`) | **54 tests: 52 passed, 0 failed, 2 skipped** (the two database tests). *Run here.* (Needs `zod`; it was linked from a copy installed in the sandbox.) |
| Browser test, compiled app in headless Chromium at 360x740 Android size, mock API | **20 of 20 passed**: every page renders with no sideways overflow and no script errors; typing in a sheet keeps focus; Back closes a sheet; ZURI suggestions need a tap; delete-data flow sends its confirmation header and explains the result; Amharic and dark theme render. *Run here, with React 19 and esbuild instead of React 18 and Vite.* |
| Frontend parse and imports | 0 problems in all JSX/JS. Server: 60 files, 0 broken imports or missing exports. *Run here.* |
| Translations | 526 keys in English and Amharic, none missing, every key used in the code exists. *Run here.* |
| Secrets scan | No tokens, keys or personal ids in source, tests or `.env.example`. *Run here.* |
| ZURI conversation code | Prompt, creator verification, injection, parsing, retry, failures, Amharic text handling *unit-tested*. `zuri:check` script mechanics dry-run with canned replies only. |

## 2. Not tested (needs live)

- `npm install`, the real `npm run build` with Vite and React 18, and `npm start`.
- **All SQL against PostgreSQL**, including migration 004 and the retention job. The two database tests (`test/zuri-memory.integration.test.js`, `test/privacy.integration.test.js`) are written to prove this but have **never been run**. Run them first.
- All HTTP routes (only individual pieces were unit-tested), both bots, Mini App login inside Telegram, Stars payments, refunds, uploads.
- A real ZURI answer: personality, Amharic quality, creator greeting. Run `npm run zuri:check` and read the replies.
- Real Android device behaviour (keyboard, safe areas, WebView performance), iOS, and the Amharic text reviewed by a native speaker.

## 3. Findings fixed in this version

Privacy and data: "Delete my data" missed seven areas (fixed); no retention for logs and chat (fixed); payments disappeared with the account (ledger added). Reliability: overlapping reminder passes, one bad user stopping all reminders, broadcast inside a request, unhandled bot start failures, no shutdown handling, notifier tied to bot start-up (all fixed). Security: no per-user rate limit, personal admin id in `.env.example`, id lists accepting junk, 24 h login window kept as a trade-off. Correctness: impossible dates (e.g. 31 February) caused a 500; stale custom category; `PAYMENT_RECORD_RETENTION_DAYS=0` ignored; missing assets returned HTML. UI: sheet focus theft, Back button, no request timeouts (old WebViews lack `AbortSignal.timeout`), focus session double-count and stale-session counting, blank screen on a render crash. See `CHANGELOG.md`.

## 4. Open items

| # | Item | Risk |
|---|---|---|
| O1 | All "needs live" items above | High until run once |
| O2 | Database TLS defaults to encrypted without certificate verification for remote hosts; set `DATABASE_SSL=verify` when your provider allows | Medium |
| O3 | Creator recognition and the "plain text" and honesty rules rely on the AI following instructions; a determined user could still try to talk it around. Creator status itself is set only by the server | Low-Medium |
| O4 | One server instance only (long polling, in-process scheduler) | Scaling |
| O5 | No data export ("download my data"), no down-migrations | Feature gap |
| O6 | Payment retention period (default about 7 years) is a placeholder: confirm with an accountant or local rules. The privacy wording should be reviewed by someone qualified | Legal |
| O7 | Initial login valid 24 h; a session left open longer shows a generic error until reopened | Low |
| O8 | Upload quota check is not atomic; images are not re-encoded on the server | Low |
| O9 | Afaan Oromo deferred by decision | Planned |
| O10 | Mobile browsers other than Telegram's, and iOS, untested | Low |

## 5. Next steps

1. Create an empty PostgreSQL database and run `TEST_DATABASE_URL=... npm test` (database tests).
2. `npm run install:all && npm run build`, then `npm run test:e2e --prefix web`.
3. Deploy with the variables in the README (set `ADMIN_TELEGRAM_IDS` and `CREATOR_TELEGRAM_IDS` privately). Test with two Telegram accounts: data isolation, creator recognition, delete flows, a 1-Star payment and refund (`/refund`), a letter for tomorrow, an upload.
4. Run `npm run zuri:check`, read the English and Amharic replies, have an Amharic speaker review the texts.
5. Android smoke test inside Telegram.
