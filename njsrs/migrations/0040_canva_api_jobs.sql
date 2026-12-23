ALTER TABLE canva_template_settings ADD COLUMN dataset_json TEXT NOT NULL DEFAULT '';
ALTER TABLE canva_template_settings ADD COLUMN dataset_checked_at TEXT;
ALTER TABLE canva_template_settings ADD COLUMN dataset_error TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS canva_connections (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL UNIQUE REFERENCES chapters(slug) ON DELETE CASCADE,
  access_token_ciphertext TEXT NOT NULL,
  refresh_token_ciphertext TEXT NOT NULL,
  access_expires_at INTEGER NOT NULL,
  scopes TEXT NOT NULL DEFAULT '',
  canva_user_id TEXT,
  connected_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS canva_oauth_states (
  state TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS canva_certificate_batches (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'running', 'ready', 'failed')),
  total INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  error_message TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS canva_certificate_jobs (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES canva_certificate_batches(id) ON DELETE CASCADE,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  winner_id TEXT NOT NULL REFERENCES award_winners(id) ON DELETE CASCADE,
  registration_id TEXT NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  student_name TEXT NOT NULL,
  school_name TEXT NOT NULL,
  project_title TEXT NOT NULL,
  award_title TEXT NOT NULL,
  placement INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'autofill_pending', 'export_pending', 'ready', 'failed')),
  autofill_job_id TEXT,
  design_id TEXT,
  design_url TEXT,
  export_job_id TEXT,
  r2_key TEXT,
  file_name TEXT,
  error_message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS canva_certificate_jobs_batch ON canva_certificate_jobs(batch_id, status, order_index);
