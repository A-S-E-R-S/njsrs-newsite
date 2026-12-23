-- Replace the original placeholder-only table with a provider-neutral job model.
-- Existing category jobs and manually saved links are preserved.
CREATE TABLE master_presentations_v2 (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  deck_type TEXT NOT NULL DEFAULT 'category' CHECK (deck_type IN ('category', 'final')),
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'ready', 'failed', 'uploaded')),
  source_project_ids TEXT NOT NULL DEFAULT '[]',
  source_count INTEGER NOT NULL DEFAULT 0,
  source_fingerprint TEXT NOT NULL DEFAULT '',
  progress INTEGER NOT NULL DEFAULT 0,
  progress_message TEXT NOT NULL DEFAULT '',
  error_message TEXT NOT NULL DEFAULT '',
  provider_job_id TEXT,
  google_presentation_url TEXT,
  uploaded_r2_key TEXT,
  uploaded_original_name TEXT,
  uploaded_content_type TEXT,
  uploaded_size_bytes INTEGER,
  corrected_source_url TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_callback_at TEXT,
  UNIQUE(chapter_slug, deck_type, category)
);

INSERT INTO master_presentations_v2 (
  id, chapter_slug, deck_type, category, status, source_project_ids, source_count,
  corrected_source_url, uploaded_r2_key, uploaded_original_name, uploaded_content_type,
  uploaded_size_bytes, created_by, created_at, updated_at
)
SELECT id, chapter_slug, 'category', category,
       CASE WHEN status = 'uploaded' THEN 'uploaded' ELSE 'queued' END,
       source_project_ids, source_count, corrected_source_url, uploaded_r2_key,
       uploaded_original_name, uploaded_content_type, uploaded_size_bytes, created_by,
       created_at, updated_at
FROM master_presentations;

DROP TABLE master_presentations;
ALTER TABLE master_presentations_v2 RENAME TO master_presentations;

CREATE INDEX master_presentations_chapter ON master_presentations(chapter_slug, status, deck_type, category);
