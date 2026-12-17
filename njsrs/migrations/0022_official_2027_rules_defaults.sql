-- Align the active NJSRS event configuration with the 2026-2027 Core Rules.
-- Every value remains editable from the admin Dates & Settings or Documents tabs.
UPDATE chapters SET
  registration_open_date = COALESCE(registration_open_date, '2026-12-04'),
  registration_deadline = COALESCE(registration_deadline, '2027-03-01'),
  internal_review_deadline = COALESCE(internal_review_deadline, '2027-02-15'),
  preliminary_judging_start = COALESCE(preliminary_judging_start, '2027-03-02'),
  preliminary_judging_end = COALESCE(preliminary_judging_end, '2027-03-28'),
  payment_deadline = COALESCE(payment_deadline, '2027-03-22'),
  finalist_selection_date = COALESCE(finalist_selection_date, '2027-03-29'),
  event_date = COALESCE(event_date, '2027-04-10'),
  event_details = CASE WHEN event_details IS NULL OR event_details = '' THEN '8:00 AM - 6:00 PM, in person' ELSE event_details END,
  event_schedule = COALESCE(event_schedule, '[{"time":"8:00-8:30 AM","title":"Check-in and set-up","description":"Participants and judges check in and prepare for the day."},{"time":"8:30-11:00 AM","title":"Oral category judging","description":"Category presentations in assigned classrooms."},{"time":"11:00 AM-12:00 PM","title":"Lunch","description":"Break for participants, judges, and volunteers."},{"time":"12:00-2:00 PM","title":"Final round","description":"Category winners present in the auditorium for final evaluation."},{"time":"2:15-4:30 PM","title":"Poster session","description":"Poster presentations and special-award judging."},{"time":"5:00-6:00 PM","title":"Awards and closing remarks","description":"Celebrate student research and announce awards."}]')
WHERE slug = 'new-jersey';

UPDATE document_requirements
SET name = 'Research report',
    description = 'Upload your 5-20 page research report as a PDF by the registration deadline.',
    deadline = (SELECT registration_deadline FROM chapters WHERE chapters.slug = document_requirements.chapter_slug)
WHERE id = 'njsrs-student-research-paper';

UPDATE document_requirements
SET deadline = '2027-04-03',
    description = 'Submit a Google Slides link only after your project is selected for the fair. Set sharing to Anyone with the link can view.'
WHERE id = 'njsrs-student-final-presentation';
