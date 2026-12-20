ALTER TABLE registrations ADD COLUMN soa_review_status TEXT NOT NULL DEFAULT 'pending' CHECK (soa_review_status IN ('pending','under_review','needs_revision','accepted'));
ALTER TABLE registrations ADD COLUMN soa_review_notes TEXT;
ALTER TABLE registrations ADD COLUMN soa_reviewed_by TEXT;
ALTER TABLE registrations ADD COLUMN soa_reviewed_at TEXT;
