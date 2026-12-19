-- Configurable deadline for the finalist Google Slides link.
ALTER TABLE chapters ADD COLUMN presentation_deadline TEXT;
UPDATE chapters SET presentation_deadline = COALESCE(
  (SELECT deadline FROM document_requirements WHERE document_requirements.chapter_slug = chapters.slug AND role = 'student' AND stage = 'finalist' AND input_type = 'link' ORDER BY sort_order LIMIT 1),
  event_date
);
