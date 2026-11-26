-- Move the founding chapter contact to the NJSRS domain.
UPDATE chapters
SET contact_email = 'newjersey@njsrs.org', updated_at = CURRENT_TIMESTAMP
WHERE slug = 'new-jersey' AND contact_email = 'fairdirector@njsrs.org';
