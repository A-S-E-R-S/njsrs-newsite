ALTER TABLE document_requirements ADD COLUMN condition_key TEXT NOT NULL DEFAULT 'always';

UPDATE document_requirements
SET name = 'Human-subjects review, exemption, or supervision record',
    description = 'For projects involving people or surveys, upload the applicable school, university, mentor, IRB, or exemption record. NJSRS does not require a separate pre-registration approval step; this is reviewed with your project materials.',
    required = 1,
    condition_key = 'human_subjects'
WHERE id = 'njsrs-student-irb';

INSERT OR IGNORE INTO document_requirements
  (id, chapter_slug, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, active, sort_order, stage, input_type, max_files, total_max_bytes, condition_key)
SELECT 'njsrs-student-vertebrate-review', slug, 'student', 'Vertebrate-animal supervision or review record',
  'Upload the applicable school, mentor, institution, or animal-care review record for work involving vertebrate animals.', 'irb', 1, registration_deadline,
  'pdf,jpg,jpeg,png', 10485760, 1, 4, 'registration', 'file', 4, 41943040, 'vertebrate_animals'
FROM chapters WHERE slug = 'new-jersey';

INSERT OR IGNORE INTO document_requirements
  (id, chapter_slug, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, active, sort_order, stage, input_type, max_files, total_max_bytes, condition_key)
SELECT 'njsrs-student-tissue-review', slug, 'student', 'Tissue, blood, or body-fluid documentation',
  'Upload the available source, safety, or review documentation for human or animal tissue, blood, body fluids, or related biological materials.', 'irb', 1, registration_deadline,
  'pdf,jpg,jpeg,png', 10485760, 1, 5, 'registration', 'file', 4, 41943040, 'tissue_or_body_fluids'
FROM chapters WHERE slug = 'new-jersey';

INSERT OR IGNORE INTO document_requirements
  (id, chapter_slug, role, name, description, kind, required, deadline, allowed_extensions, max_bytes, active, sort_order, stage, input_type, max_files, total_max_bytes, condition_key)
SELECT 'njsrs-student-hazard-review', slug, 'student', 'Hazard or biosafety documentation',
  'Upload the applicable school, mentor, lab, or institution safety documentation for potentially hazardous chemicals or biological agents.', 'irb', 1, registration_deadline,
  'pdf,jpg,jpeg,png', 10485760, 1, 6, 'registration', 'file', 4, 41943040, 'hazardous_materials'
FROM chapters WHERE slug = 'new-jersey';
