ALTER TABLE schools ADD COLUMN payment_received INTEGER NOT NULL DEFAULT 0;
ALTER TABLE schools ADD COLUMN payment_received_at TEXT;
ALTER TABLE schools ADD COLUMN payment_notes TEXT NOT NULL DEFAULT '';

ALTER TABLE document_requirements ADD COLUMN max_files INTEGER NOT NULL DEFAULT 1;
ALTER TABLE document_requirements ADD COLUMN total_max_bytes INTEGER NOT NULL DEFAULT 26214400;

ALTER TABLE judge_scores ADD COLUMN rank_choice INTEGER;

CREATE TABLE IF NOT EXISTS judging_tie_resolutions (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES judging_rounds(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  decision TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  UNIQUE(round_id, project_id)
);

UPDATE document_requirements SET max_files = 8, total_max_bytes = 52428800
WHERE kind IN ('irb', 'other') AND role = 'student';
UPDATE document_requirements SET max_files = 1, total_max_bytes = max_bytes
WHERE input_type = 'link';
