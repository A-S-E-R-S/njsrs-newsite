-- Corrected master decks stay in Google Slides. The Worker stores only the
-- approved link and audit metadata; it does not download or convert the deck.
ALTER TABLE master_presentations ADD COLUMN corrected_source_url TEXT;
