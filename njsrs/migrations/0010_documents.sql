CREATE TABLE IF NOT EXISTS document_requirements (
  id TEXT PRIMARY KEY,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('student','sra','judge')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL CHECK(kind IN ('presentation','soa','irb','other')),
  required INTEGER NOT NULL DEFAULT 1,
  deadline TEXT,
  allowed_extensions TEXT NOT NULL DEFAULT 'pdf,ppt,pptx,doc,docx',
  max_bytes INTEGER NOT NULL DEFAULT 10485760,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch())
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  requirement_id TEXT NOT NULL REFERENCES document_requirements(id) ON DELETE CASCADE,
  chapter_slug TEXT NOT NULL REFERENCES chapters(slug) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  registration_id TEXT REFERENCES registrations(id) ON DELETE SET NULL,
  r2_key TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','under_review','accepted','needs_revision','rejected','superseded')),
  review_notes TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT(unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_document_requirements_chapter_role ON document_requirements(chapter_slug, role, active, sort_order);
CREATE INDEX IF NOT EXISTS idx_documents_registration ON documents(registration_id, status);
CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(user_id, chapter_slug);

INSERT OR IGNORE INTO document_requirements
  (id, chapter_slug, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, sort_order)
SELECT 'njsrs-student-presentation', slug, 'student', 'Presentation file',
  'Upload the presentation file you will use for judging.', 'presentation', 1, registration_deadline,
  'ppt,pptx,pdf', 26214400, 1
FROM chapters WHERE slug = 'new-jersey';

INSERT OR IGNORE INTO document_requirements
  (id, chapter_slug, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, sort_order)
SELECT 'njsrs-student-irb', slug, 'student', 'IRB or approval form',
  'Upload the applicable research approval form. If it does not apply, your SRA can review the requirement.', 'irb', 0,
  registration_deadline, 'pdf,jpg,jpeg,png', 10485760, 2
FROM chapters WHERE slug = 'new-jersey';
