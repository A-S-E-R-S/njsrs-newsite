-- A student may select which SRA at the school should manage the registration.
-- NULL preserves older school-level registrations and keeps them visible to all
-- SRAs until an admin or SRA assigns them.
ALTER TABLE registrations ADD COLUMN sra_registration_id TEXT REFERENCES registrations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS registrations_sra_assignment ON registrations(sra_registration_id, chapter_slug);
