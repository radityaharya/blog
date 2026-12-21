-- Where a play came from: 'api' (the cron) or 'import' (Spotify's extended streaming history export).
ALTER TABLE spotify_plays ADD COLUMN src TEXT NOT NULL DEFAULT 'api';
