CREATE TABLE IF NOT EXISTS canva_template_settings (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL UNIQUE REFERENCES chapters(slug) ON DELETE CASCADE,
  template_url TEXT NOT NULL DEFAULT '',
  template_id TEXT NOT NULL DEFAULT '',
  template_kind TEXT NOT NULL DEFAULT 'brand_template' CHECK (template_kind IN ('brand_template', 'design')),
  notes TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
