-- Dynamic category registry and preference/assignment workflow.
-- Existing projects keep their legacy `focus` value for compatibility; new
-- registrations store a preference separately until an admin assigns a category.
CREATE TABLE IF NOT EXISTS project_categories (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE ON UPDATE CASCADE,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(chapter_slug, name)
);
CREATE INDEX IF NOT EXISTS project_categories_chapter ON project_categories(chapter_slug, active, sort_order, name);

ALTER TABLE projects ADD COLUMN category_preference TEXT NOT NULL DEFAULT '';
ALTER TABLE projects ADD COLUMN category_id TEXT REFERENCES project_categories(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS category_switch_requests (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE ON UPDATE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  requested_category_id TEXT NOT NULL REFERENCES project_categories(id) ON DELETE CASCADE,
  requested_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  round_id TEXT REFERENCES judging_rounds(id) ON DELETE SET NULL,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  admin_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS category_switch_requests_queue ON category_switch_requests(chapter_slug, status, created_at);

-- Seed the registry from the existing chapter JSON. The old JSON remains as a
-- fallback for older environments and can be removed after verification.
INSERT OR IGNORE INTO project_categories (id, chapter_slug, name, sort_order)
SELECT c.slug || ':category:' || lower(replace(replace(trim(j.value), ' ', '-'), '/', '-')),
       c.slug, trim(j.value), CAST(j.key AS INTEGER)
FROM chapters c, json_each(c.categories) j
WHERE trim(j.value) <> '';

-- Existing assigned projects become linked to the matching category record.
UPDATE projects
SET category_id = (
  SELECT pc.id FROM project_categories pc
  WHERE pc.chapter_slug = projects.chapter_slug AND pc.name = projects.focus
)
WHERE focus <> '' AND category_id IS NULL;

UPDATE projects
SET category_preference = focus
WHERE category_preference = '' AND focus <> '';
