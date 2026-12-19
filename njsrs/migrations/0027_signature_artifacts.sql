-- Immutable, exportable signature files. Each signing event keeps its own
-- SVG artifact and SHA-256 hash so later signatures do not overwrite history.
CREATE TABLE IF NOT EXISTS signature_artifacts (
  id TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('soa','photo_release')),
  signer_role TEXT NOT NULL CHECK (signer_role IN ('student','parent','teacher','mentor')),
  signature_text TEXT NOT NULL,
  r2_key TEXT NOT NULL UNIQUE,
  sha256 TEXT NOT NULL,
  signed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_signature_artifacts_registration ON signature_artifacts(registration_id, purpose, signer_role, signed_at);
