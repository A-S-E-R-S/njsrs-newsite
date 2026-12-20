ALTER TABLE registrations ADD COLUMN photo_release_opt_out_requested INTEGER NOT NULL DEFAULT 0;
ALTER TABLE signature_requests ADD COLUMN photo_opt_out INTEGER NOT NULL DEFAULT 0;
