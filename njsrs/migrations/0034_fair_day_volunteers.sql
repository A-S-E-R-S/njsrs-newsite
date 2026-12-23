-- Fair-day volunteers have a separate, least-privilege portal. They are not
-- chapter admins, judges, SRAs, students, or proctors.
CREATE TABLE IF NOT EXISTS fair_day_volunteers (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE ON UPDATE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(chapter_slug, user_id)
);
CREATE INDEX IF NOT EXISTS fair_day_volunteers_user ON fair_day_volunteers(user_id, status);
