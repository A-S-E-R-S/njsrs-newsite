ALTER TABLE proctor_assignments ADD COLUMN scoring_status TEXT NOT NULL DEFAULT 'waiting';
ALTER TABLE proctor_assignments ADD COLUMN scoring_open_at TEXT;
ALTER TABLE proctor_assignments ADD COLUMN scoring_closed_at TEXT;
ALTER TABLE proctor_assignments ADD COLUMN scoring_started_by TEXT;
ALTER TABLE proctor_assignments ADD COLUMN scoring_closed_by TEXT;
