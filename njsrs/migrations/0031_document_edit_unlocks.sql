-- Per-requirement post-deadline edit permissions. A student can never unlock
-- their entire registration; an admin must explicitly unlock one requirement.
CREATE TABLE IF NOT EXISTS document_edit_unlocks (
  registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  requirement_id TEXT NOT NULL REFERENCES document_requirements(id) ON DELETE CASCADE,
  unlocked_by TEXT NOT NULL REFERENCES users(id),
  unlocked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (registration_id, requirement_id)
);

CREATE INDEX IF NOT EXISTS idx_document_edit_unlocks_registration
  ON document_edit_unlocks(registration_id);

-- SOA is stored on registrations rather than in documents, so it has its own
-- item-specific permission and audit fields.
ALTER TABLE registrations ADD COLUMN soa_edit_unlocked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE registrations ADD COLUMN soa_edit_unlocked_by TEXT;
ALTER TABLE registrations ADD COLUMN soa_edit_unlocked_at TEXT;
