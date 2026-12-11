ALTER TABLE chapters ADD COLUMN finalists_revealed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chapters ADD COLUMN finalists_revealed_at TEXT;
ALTER TABLE award_winners ADD COLUMN placement INTEGER NOT NULL DEFAULT 1;
