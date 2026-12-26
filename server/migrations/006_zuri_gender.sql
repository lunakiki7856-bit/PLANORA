-- Each person chooses how ZURI appears and speaks. Female stays the default.
ALTER TABLE users ADD COLUMN zuri_gender TEXT NOT NULL DEFAULT 'female' CHECK (zuri_gender IN ('female','male'));
