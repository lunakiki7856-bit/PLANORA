# PLANORA: Plan your life. Make it happen.

A Telegram Mini App and bot for planning, goals and progress, with the AI companion **ZURI**. Created by Diana Alemayehu.

**Stack:** React 18 + Vite · Node.js 20+ and Express · PostgreSQL · grammY (Telegram) · plain organised CSS. Languages: **English and Amharic** (Afaan Oromo is deferred until it can be translated and reviewed properly).

```
server/             Express API, PostgreSQL migrations, public bot, admin bot, reminders
  migrations/       001 core, 002 spaces + Premium, 003 ZURI memory, 004 privacy and retention
  src/routes/       me, plans, tasks, home, stats/universe, zuri, admin, savings, focus, memories, dreams, letters, premium, files
  src/services/     telegramAuth, privacy, retention, paymentLedger, zuri*, notifier, broadcast, ...
  src/bot/          publicBot.js, adminBot.js, text.js (bot messages, EN/AM)
  scripts/          zuri-live-check.mjs (real-AI smoke test, needs your API key)
  test/             unit tests + two database integration tests (skipped without TEST_DATABASE_URL)
web/                Mini App (React)
  src/i18n/         en.js, am.js (+ .feat.js): all text lives here
  src/pages/        Home, Plans, Zuri, Universe, Progress, Profile, More, Focus, Savings, Memories, Dreams, Letters, Premium
  e2e/              browser test (Playwright) with a test-only mock API
AUDIT.md            what was found, fixed and still open
CHANGELOG.md        what changed in this version
```

## 1. Set up (local)

You need Node.js 20+ and PostgreSQL 14+.

1. `cp .env.example .env` and fill it in (section 3). Create an empty database and put its URL in `DATABASE_URL`.
2. `npm run install:all`
3. `npm run build` (builds the Mini App into `web/dist`; the server serves it)
4. `npm start` (applies migrations, then starts the API, the public bot, the admin bot and the reminder scheduler)

**In a normal browser, without Telegram:** set `DEV_AUTH_BYPASS=true` (ignored when `NODE_ENV=production`, and refused together with an https `PUBLIC_URL`), run `npm run dev:server` and `npm run dev:web`, open http://localhost:5173.

## 2. Deploy (any host that runs Node and PostgreSQL, for example Replit, Railway, Render, a VPS)

1. Create a PostgreSQL database; copy its connection string to `DATABASE_URL`.
2. Set the environment variables below **in the host's secret settings, never in files you commit**. Set `NODE_ENV=production` and `PUBLIC_URL` to your HTTPS address.
3. Build command: `npm run install:all && npm run build`. Start command: `npm start` (runs migrations first).
4. In @BotFather: create the public bot and the admin bot, copy both tokens, and (optional) set the Mini App / menu button. The server sets the menu button and the command list itself on start.
5. Open the bot in Telegram, send `/start`, tap **Open PLANORA**.

Telegram needs **HTTPS**. Run **one** server instance (reminders run inside it).

**Telegram delivery:** `TELEGRAM_MODE=polling` (default) or `webhook`. In webhook mode the server registers `PUBLIC_URL/telegram/public` and `/telegram/admin` itself and checks Telegram's secret header.

**Ready-made deployment files:** `render.yaml` (Render Blueprint with a database), `Dockerfile` and `docker-compose.yml` (own server). `.github/workflows/ci.yml` installs, tests and builds on every push.

Optional: set `DATABASE_SSL=verify` (and `DATABASE_CA_CERT`) once your database provider's certificate can be verified. The default for a remote production database is an encrypted connection without certificate verification.

## 3. Environment variables

| Name | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `BOT_TOKEN` | yes | Public bot token. Also verifies every Mini App login and creates Stars invoices |
| `PUBLIC_URL` | for the Open button | HTTPS address of the deployed app |
| `ADMIN_BOT_TOKEN` | for the admin bot | Private admin bot token |
| `ADMIN_TELEGRAM_IDS` | for admin | Comma-separated numeric Telegram ids. **Empty by default**: nobody is admin until you set it, privately, in production |
| `CREATOR_TELEGRAM_IDS` | for creator recognition | Diana's numeric Telegram id. Empty = nobody is recognised as the creator. Find an id with @userinfobot |
| `ANTHROPIC_API_KEY`, `ZURI_MODEL` | for ZURI | Empty key = ZURI honestly says she is not connected. Default model `claude-sonnet-5-5` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | optional | If the key is set, ZURI uses Google Gemini instead of Claude (default `gemini-3.8-flash`). On the free tier Google may use and review chats; the app and `/privacy` say so |
| `PREMIUM_MONTHLY_STARS`, `PREMIUM_YEARLY_STARS` | optional | Prices in Telegram Stars (defaults 250 and 2000) |
| `PAYMENT_RECORD_RETENTION_DAYS` | optional | How long the minimal payment ledger is kept after account deletion (default 2555 = about 7 years; `0` = keep until you remove it). A default, not legal advice: confirm the period with your accountant |
| `DATABASE_SSL`, `DATABASE_CA_CERT` | optional | `verify`, `no-verify` or `off` (see above) |
| `TELEGRAM_MODE` | optional | `polling` (default) or `webhook` |
| `NODE_ENV`, `PORT`, `DEV_AUTH_BYPASS` | optional | `NODE_ENV=production` on real deployments; bypass is for local testing only |

`.env.example` contains no real credentials and no personal ids. `.env` is git-ignored.

## 4. What is in the app

Home, Plans and tasks, Progress (XP, levels, streaks, achievements), Universe (a sky built from your real progress), **ZURI** (chat in English and Amharic with saved memories and plan suggestions), Focus Room, Savings Goals (personal tracking only, no bank connection), Memory Lane (photos), Dream Board, Future Me letters, Premium (Telegram Stars), Profile (language, theme, notifications, privacy). Bot commands: `/start /app /plans /today /progress /zuri /premium /paysupport /terms /privacy /settings /help`.

### ZURI

- **Honest about actions.** She cannot create or save anything herself. A plan is offered as an **Add to my plans** button; a memory as a **Remember this?** question. Nothing is saved until the user taps, and the app says "saved" only after the server confirms.
- **Creator recognition.** Only a verified Telegram login whose id is in `CREATOR_TELEGRAM_IDS` is told `VERIFIED_CREATOR = YES`. Typing "I'm Diana", or naming a plan or yourself that way, gives nothing. Ids never reach the AI. She greets the creator at the start of a conversation, not in every reply.
- **Languages.** Replies in the language the user writes (English or Amharic, Ge'ez script). Plain text only (the chat does not render Markdown).
- **Memory.** Short facts in `zuri_memories`, listed, added, edited and deleted from the star button. Passwords, card numbers and ID-like numbers are refused. Maximum 60 memories.
- **Reliability.** One automatic retry when the AI service is busy or the connection drops; clear messages for timeout, busy, not configured; a per-user limit of 10 messages a minute and a daily limit (30 free, 300 Premium).
- **Real-AI check.** After adding your key run `ANTHROPIC_API_KEY=... npm run zuri:check --prefix server`. It runs scripted English and Amharic conversations through the app's own prompt and parsing code and prints every reply. Automatic checks cover the creator answer, impostors, Amharic script, plan buttons and secrets; **tone and Amharic quality still need a human reading**.

### Telegram Stars (Premium)

No payment provider is needed (currency `XTR`). The server stores an order, creates an invoice link with the order id as payload, answers Telegram's pre-checkout only for a matching pending order (right payer, currency, price, under 24 hours old), and grants Premium only on `successful_payment` (the unique charge id makes repeats harmless). Monthly is a real 30-day Telegram subscription; yearly is one payment. Every payment is also written to a small retained **payment ledger**. A payment that cannot be matched to an account (for example a renewal after the account was deleted) is recorded as unmatched. Admin bot: `/unmatched` lists them, `/refund <charge_id>` refunds through Telegram and removes the Premium time it granted. Test first with `PREMIUM_MONTHLY_STARS=1`.

## 5. Privacy: what "Delete" really does

Defined in one place (`server/src/services/privacy.js`) and checked by tests that fail if a new user-owned table is not classified.

| | **Delete my data** (account stays) | **Delete my account** |
|---|---|---|
| Plans, tasks, achievements | deleted | deleted |
| ZURI conversations and memories | deleted | deleted |
| Savings goals and entries, focus history | deleted | deleted |
| Memory Lane, Dream Board, Future Me letters, all photos | deleted | deleted |
| Reminder log | deleted | deleted |
| Universe name and look | reset | deleted |
| Account (Telegram id, name), settings, language, theme | kept | deleted |
| Premium access, orders and payments | kept | deleted |
| **Minimal payment ledger** (Telegram id, payment id, amount, date; no content) | kept | **kept** for payment, refund and legal reasons, then purged after `PAYMENT_RECORD_RETENTION_DAYS` |
| **Deletion receipt** (Telegram id, scope, time; no content) | written | written, purged after 2 years |

Both actions run in one database transaction. Deleting an account does **not** cancel a monthly Telegram subscription: the app warns the user to cancel it in Telegram. The Profile screen and `/privacy` explain this in English and Amharic.

Retention job (hourly): error log 30 days; reminder log 60 days; unpaid orders older than 7 days; each person's newest 1000 ZURI messages kept. Admins see totals only, never plans, conversations, letters or photos.

## 6. Security summary

Telegram `initData` HMAC verification (24 h limit, user id only from verified data); every query scoped to the user; zod validation including real calendar dates; helmet and CSP; per-IP and per-user rate limits; image signature checks (SVG refused); allow-listed admins checked on the server; background-only broadcasts; no secrets in source or `.env.example`; `DEV_AUTH_BYPASS` impossible in production; `unhandledRejection` logged instead of crashing. Open items are listed in `AUDIT.md`.

## 7. Tests

| Command | What it runs |
|---|---|
| `npm test` | 54 server tests: login signature, levels, dates, money, images, Stars rules, focus, letters, ZURI prompt/parsing/retry, privacy and retention rules, ledger and refunds, broadcast loop, TLS options |
| `TEST_DATABASE_URL=postgres://... npm test` | also runs the two **database** tests on an **empty** database (it drops the `public` schema): ZURI memory isolation and the full privacy flow (data deletion, account deletion, retained ledger, isolation between two users, retention job) |
| `npm run test:e2e --prefix web` | builds the app and runs 20 browser checks at Android-phone size (needs `npm install` in `web` and `npx playwright install chromium`) |
| `npm run zuri:check --prefix server` | real AI conversation check (needs `ANTHROPIC_API_KEY`) |

The browser test uses a mock API written only for tests (`web/e2e/mock-api.mjs`). It is never used in production and proves nothing about the real server.

## 8. Languages

To add one: create `web/src/i18n/<code>.js` (and `.feat.js`), register it in `web/src/i18n/index.js`, add the code to `SUPPORTED_LANGUAGES` in `server/src/routes/me.js`, and add a block to `server/src/bot/text.js`. Missing keys fall back to English. The Amharic text should be read by a native speaker before launch, especially the privacy, payment and ZURI texts.

## 9. Notes

XP: 10 per completed task, 50 per completed plan; level n starts at 100·(n−1)² XP. Reminders run in-process every minute in each user's own time zone. Photos are resized on the phone, stored in PostgreSQL and served only to their owner. Migrations run in filename order, once each, under a database lock; there are no down-migrations.
