-- Preliminary review is an asynchronous document review before fair selection.
PRAGMA foreign_keys = OFF;
ALTER TABLE judging_rounds RENAME TO judging_rounds_legacy;
CREATE TABLE judging_rounds (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  name TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('preliminary', 'oral', 'poster', 'final')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (chapter_slug, name)
);
INSERT INTO judging_rounds (id, chapter_slug, name, format, active, created_at)
SELECT id, chapter_slug, name, format, active, created_at FROM judging_rounds_legacy;
DROP TABLE judging_rounds_legacy;
CREATE INDEX IF NOT EXISTS judging_rounds_chapter ON judging_rounds(chapter_slug, format);
PRAGMA foreign_keys = ON;
