-- 0020 rebuilt judging_rounds. SQLite preserved dependent foreign keys against
-- the temporary legacy name, so rebuild those small tables with live references.
PRAGMA foreign_keys = OFF;

ALTER TABLE judge_scores RENAME TO judge_scores_legacy;
ALTER TABLE judge_assignments RENAME TO judge_assignments_legacy;
CREATE TABLE judge_assignments (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES judging_rounds(id) ON DELETE CASCADE,
  judge_registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  room TEXT NOT NULL DEFAULT '', session_label TEXT NOT NULL DEFAULT '', order_index INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()), UNIQUE (round_id, judge_registration_id, project_id)
);
INSERT INTO judge_assignments SELECT * FROM judge_assignments_legacy;
DROP TABLE judge_assignments_legacy;
CREATE INDEX IF NOT EXISTS judge_assignments_judge ON judge_assignments(judge_registration_id, round_id);
CREATE INDEX IF NOT EXISTS judge_assignments_project ON judge_assignments(project_id, round_id);
CREATE TABLE judge_scores (
  id TEXT PRIMARY KEY, assignment_id TEXT NOT NULL UNIQUE REFERENCES judge_assignments(id) ON DELETE CASCADE,
  scores TEXT NOT NULL DEFAULT '{}', comments TEXT NOT NULL DEFAULT '', submitted_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()), rank_choice INTEGER
);
INSERT INTO judge_scores SELECT * FROM judge_scores_legacy;
DROP TABLE judge_scores_legacy;

ALTER TABLE judging_tie_resolutions RENAME TO judging_tie_resolutions_legacy;
CREATE TABLE judging_tie_resolutions (
  id TEXT PRIMARY KEY, round_id TEXT NOT NULL REFERENCES judging_rounds(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, decision TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '', resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()), UNIQUE(round_id, project_id)
);
INSERT INTO judging_tie_resolutions SELECT * FROM judging_tie_resolutions_legacy;
DROP TABLE judging_tie_resolutions_legacy;

ALTER TABLE judging_room_assignments RENAME TO judging_room_assignments_legacy;
CREATE TABLE judging_room_assignments (
  id TEXT PRIMARY KEY, chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  round_id TEXT NOT NULL REFERENCES judging_rounds(id) ON DELETE CASCADE, category TEXT NOT NULL,
  room TEXT NOT NULL, session_label TEXT NOT NULL DEFAULT '', UNIQUE(round_id, category)
);
INSERT INTO judging_room_assignments SELECT * FROM judging_room_assignments_legacy;
DROP TABLE judging_room_assignments_legacy;

ALTER TABLE tie_break_votes RENAME TO tie_break_votes_legacy;
CREATE TABLE tie_break_votes (
  id TEXT PRIMARY KEY, chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  round_id TEXT NOT NULL REFERENCES judging_rounds(id) ON DELETE CASCADE, tie_group TEXT NOT NULL,
  judge_registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  winner_project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(round_id, tie_group, judge_registration_id)
);
INSERT INTO tie_break_votes SELECT * FROM tie_break_votes_legacy;
DROP TABLE tie_break_votes_legacy;

ALTER TABLE award_winners RENAME TO award_winners_legacy;
CREATE TABLE award_winners (
  id TEXT PRIMARY KEY, chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  award_type TEXT NOT NULL CHECK(award_type IN ('special','oral','poster','final')),
  award_id TEXT REFERENCES special_awards(id) ON DELETE SET NULL,
  round_id TEXT REFERENCES judging_rounds(id) ON DELETE SET NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '', selected_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, source TEXT NOT NULL DEFAULT 'manual', placement INTEGER NOT NULL DEFAULT 1,
  UNIQUE(chapter_slug, award_type, award_id, round_id, project_id)
);
INSERT INTO award_winners SELECT * FROM award_winners_legacy;
DROP TABLE award_winners_legacy;
CREATE INDEX IF NOT EXISTS award_winners_chapter ON award_winners(chapter_slug, award_type);

ALTER TABLE proctor_assignments RENAME TO proctor_assignments_legacy;
CREATE TABLE proctor_assignments (
  id TEXT PRIMARY KEY, chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  proctor_id TEXT NOT NULL REFERENCES proctors(id) ON DELETE CASCADE,
  round_id TEXT NOT NULL REFERENCES judging_rounds(id) ON DELETE CASCADE, category TEXT NOT NULL,
  room TEXT NOT NULL DEFAULT '', expected_minutes INTEGER NOT NULL DEFAULT 18, active INTEGER NOT NULL DEFAULT 1,
  scoring_status TEXT NOT NULL DEFAULT 'waiting', scoring_open_at TEXT, scoring_closed_at TEXT,
  scoring_started_by TEXT, scoring_closed_by TEXT, UNIQUE(proctor_id, round_id, category)
);
INSERT INTO proctor_assignments SELECT * FROM proctor_assignments_legacy;
DROP TABLE proctor_assignments_legacy;
CREATE INDEX IF NOT EXISTS proctor_assignments_round ON proctor_assignments(round_id, category);

PRAGMA foreign_keys = ON;
