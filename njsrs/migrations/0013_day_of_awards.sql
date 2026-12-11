ALTER TABLE documents ADD COLUMN storage_deleted_at TEXT;

CREATE TABLE IF NOT EXISTS event_checkins (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  checked_in_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  checked_out_at TEXT,
  note TEXT NOT NULL DEFAULT '',
  UNIQUE(chapter_slug, registration_id)
);

CREATE TABLE IF NOT EXISTS judging_room_assignments (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  round_id TEXT NOT NULL REFERENCES judging_rounds(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  room TEXT NOT NULL,
  session_label TEXT NOT NULL DEFAULT '',
  UNIQUE(round_id, category)
);

CREATE TABLE IF NOT EXISTS tie_break_votes (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  round_id TEXT NOT NULL REFERENCES judging_rounds(id) ON DELETE CASCADE,
  tie_group TEXT NOT NULL,
  judge_registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  winner_project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(round_id, tie_group, judge_registration_id)
);

CREATE TABLE IF NOT EXISTS award_winners (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  award_type TEXT NOT NULL CHECK(award_type IN ('special','oral','poster','final')),
  award_id TEXT REFERENCES special_awards(id) ON DELETE SET NULL,
  round_id TEXT REFERENCES judging_rounds(id) ON DELETE SET NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  selected_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(chapter_slug, award_type, award_id, round_id, project_id)
);

CREATE INDEX IF NOT EXISTS event_checkins_chapter ON event_checkins(chapter_slug, checked_in_at);
CREATE INDEX IF NOT EXISTS award_winners_chapter ON award_winners(chapter_slug, award_type);
