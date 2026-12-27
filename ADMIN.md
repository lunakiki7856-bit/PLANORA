# Admin Mini App

Send `/start` to the admin bot and tap **Open Admin Dashboard**. The page is served at `/admin` by the same web service.

## Access
- `ADMIN_TELEGRAM_IDS`: owners (view and change).
- `ADMIN_VIEWER_IDS` (optional): view only.
- Every request is verified on the server with the admin bot's signed Telegram data, valid for 4 hours.
  There is no registration and nothing is stored in the browser.

## What it does
Overview, users (search, suspend, restore), ZURI (status, live test, limits, pause, failures), premium (Stars payments, refunds),
announcements (audience, preview, confirm, duplicate protection, delivery counts), analytics, system health, settings
(maintenance mode, notifications) and an audit log.

Private content (plan titles, tasks, memories, letters, ZURI chats) is never returned by the admin API.

## Database
`server/migrations/007_admin.sql` is additive and runs automatically at start-up.

No BotFather setup is needed.
