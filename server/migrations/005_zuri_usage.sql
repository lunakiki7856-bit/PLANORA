-- ZURI daily limit counter. Counting stored chat messages let "Clear chat" reset the limit.
ALTER TABLE users ADD COLUMN zuri_used INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN zuri_window_start TIMESTAMPTZ;
