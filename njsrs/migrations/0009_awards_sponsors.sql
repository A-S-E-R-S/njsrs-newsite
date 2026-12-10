CREATE TABLE IF NOT EXISTS sponsors (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  tier TEXT NOT NULL DEFAULT 'Supporter',
  name TEXT NOT NULL,
  logo TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  amount TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS special_awards (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  name TEXT NOT NULL,
  donor TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS special_award_judges (
  award_id TEXT NOT NULL REFERENCES special_awards(id) ON DELETE CASCADE,
  judge_registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (award_id, judge_registration_id)
);

CREATE INDEX IF NOT EXISTS sponsors_chapter ON sponsors(chapter_slug, active, sort_order);
CREATE INDEX IF NOT EXISTS special_awards_chapter ON special_awards(chapter_slug, active, sort_order);

INSERT OR IGNORE INTO sponsors (id, chapter_slug, tier, name, logo, url, amount, sort_order) VALUES
('sponsor-mef', 'new-jersey', 'Presenting Sponsor', 'Millburn Education Foundation', '/images/sponsors/mef.png', 'https://millburnedfoundation.org', '$1,500+', 1),
('sponsor-beyond-young', 'new-jersey', 'Bronze', 'Beyond Young Academy', '/images/sponsors/beyond-young.png', 'https://beyondyoung.org', '$250 – $499', 2),
('sponsor-aops', 'new-jersey', 'Bronze', 'Art of Problem Solving', '/images/sponsors/aops.png', 'https://artofproblemsolving.com', '$250 – $499', 3),
('sponsor-clemenzas', 'new-jersey', 'Bronze', 'Clemenza''s Brick Oven Pizza', '', '', '$250 – $499', 4);
