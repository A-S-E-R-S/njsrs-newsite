CREATE TABLE IF NOT EXISTS proctors (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(chapter_slug, user_id)
);

ALTER TABLE event_checkins ADD COLUMN attendance_status TEXT NOT NULL DEFAULT 'present';

CREATE TABLE IF NOT EXISTS proctor_assignments (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  proctor_id TEXT NOT NULL REFERENCES proctors(id) ON DELETE CASCADE,
  round_id TEXT NOT NULL REFERENCES judging_rounds(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  room TEXT NOT NULL DEFAULT '',
  expected_minutes INTEGER NOT NULL DEFAULT 18,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE(proctor_id, round_id, category)
);

CREATE TABLE IF NOT EXISTS proctor_sessions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL UNIQUE REFERENCES proctor_assignments(id) ON DELETE CASCADE,
  current_project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  current_index INTEGER NOT NULL DEFAULT 0,
  phase TEXT NOT NULL DEFAULT 'presentation' CHECK(phase IN ('presentation','judge_qa','audience_qa','stopped')),
  started_at TEXT,
  stopped_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS proctor_presenter_progress (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES proctor_sessions(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting','presenting','complete')),
  started_at TEXT,
  completed_at TEXT,
  UNIQUE(session_id, project_id)
);

CREATE TABLE IF NOT EXISTS proctor_alerts (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  assignment_id TEXT NOT NULL REFERENCES proctor_assignments(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  acknowledged_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS proctor_assignments_round ON proctor_assignments(round_id, category);
CREATE INDEX IF NOT EXISTS proctor_alerts_chapter ON proctor_alerts(chapter_slug, acknowledged_at, created_at);
