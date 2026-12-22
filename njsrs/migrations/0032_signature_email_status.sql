-- Record whether each invitation was handed to Cloudflare Email Sending.
-- This distinguishes an email that was queued from one that failed locally.
ALTER TABLE signature_requests ADD COLUMN email_sent_at TEXT;
ALTER TABLE signature_requests ADD COLUMN email_error TEXT;
