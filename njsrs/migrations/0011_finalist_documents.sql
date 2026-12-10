ALTER TABLE chapters ADD COLUMN finalist_selection_date TEXT;
ALTER TABLE registrations ADD COLUMN fair_selected INTEGER NOT NULL DEFAULT 0;
ALTER TABLE document_requirements ADD COLUMN stage TEXT NOT NULL DEFAULT 'registration';
ALTER TABLE document_requirements ADD COLUMN input_type TEXT NOT NULL DEFAULT 'file';
ALTER TABLE documents ADD COLUMN source_url TEXT;
ALTER TABLE documents ADD COLUMN student_comment TEXT NOT NULL DEFAULT '';

UPDATE document_requirements SET required = 0, active = 0, stage = 'finalist', input_type = 'link'
WHERE kind = 'presentation' AND role = 'student';

INSERT OR IGNORE INTO document_requirements
  (id, chapter_slug, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, active, sort_order, stage, input_type)
SELECT 'njsrs-student-research-paper', slug, 'student', 'Research paper',
  'Upload your research paper as a PDF by the registration deadline.', 'other', 1, registration_deadline,
  'pdf', 15728640, 1, 1, 'registration', 'file'
FROM chapters WHERE slug = 'new-jersey';

INSERT OR IGNORE INTO document_requirements
  (id, chapter_slug, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, active, sort_order, stage, input_type)
SELECT 'njsrs-student-abstract', slug, 'student', 'Abstract',
  'Upload your project abstract as a PDF by the registration deadline.', 'other', 1, registration_deadline,
  'pdf', 5242880, 1, 2, 'registration', 'file'
FROM chapters WHERE slug = 'new-jersey';

INSERT OR IGNORE INTO document_requirements
  (id, chapter_slug, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, active, sort_order, stage, input_type)
SELECT 'njsrs-student-final-presentation', slug, 'student', 'Final-round Google Slides link',
  'Only submit this after NJSRS confirms that your project has been selected for the fair.', 'presentation', 1, finalist_selection_date,
  '', 0, 1, 3, 'finalist', 'link'
FROM chapters WHERE slug = 'new-jersey';
