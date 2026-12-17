-- One auditable placeholder job and optional manually corrected file per category.
-- The actual Google Slides combination remains an external Apps Script integration.
CREATE TABLE IF NOT EXISTS master_presentations (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'uploaded')),
  source_project_ids TEXT NOT NULL DEFAULT '[]',
  source_count INTEGER NOT NULL DEFAULT 0,
  uploaded_r2_key TEXT,
  uploaded_original_name TEXT,
  uploaded_content_type TEXT,
  uploaded_size_bytes INTEGER,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(chapter_slug, category)
);

CREATE INDEX IF NOT EXISTS master_presentations_chapter ON master_presentations(chapter_slug, status, category);
