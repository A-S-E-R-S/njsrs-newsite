-- Portal-based electronic signatures. Raw invitation tokens never live in D1;
-- only their SHA-256 hashes are stored. Signed records retain consent text,
-- timestamp, and the signer identity needed for an exportable audit trail.
CREATE TABLE IF NOT EXISTS signature_requests (
  id TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  purpose TEXT NOT NULL DEFAULT 'soa' CHECK (purpose IN ('soa','photo_release')),
  signer_role TEXT NOT NULL CHECK (signer_role IN ('parent','teacher','mentor')),
  signer_name TEXT NOT NULL,
  signer_email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','signed','declined','expired')),
  signature_text TEXT,
  consent_text TEXT,
  signed_at TEXT,
  signed_ip_hash TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_signature_requests_registration ON signature_requests(registration_id, signer_role, status);
CREATE INDEX IF NOT EXISTS idx_signature_requests_token ON signature_requests(token_hash);

ALTER TABLE registrations ADD COLUMN soa_parent_email TEXT;
ALTER TABLE registrations ADD COLUMN soa_teacher_email TEXT;
ALTER TABLE registrations ADD COLUMN soa_mentor_email TEXT;
ALTER TABLE registrations ADD COLUMN photo_release_parent_name TEXT;
ALTER TABLE registrations ADD COLUMN photo_release_parent_email TEXT;
ALTER TABLE registrations ADD COLUMN photo_release_parent_signature TEXT;
ALTER TABLE registrations ADD COLUMN photo_release_signed_at TEXT;
