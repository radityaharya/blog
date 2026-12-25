-- The main artist on its own, so plays can be added up by artist: `artists` joins everyone credited with commas, and some
-- names have a comma in them. WITHOUT ROWID stores the key once, which halves the rows written by a history import.
-- src is now 'api' (the cron), 'import' (extended streaming history) or 'year' (the one-year account data export).
CREATE TABLE spotify_plays_new (
    played_at INTEGER NOT NULL,
    track_id TEXT NOT NULL,
    title TEXT NOT NULL,
    artist TEXT NOT NULL DEFAULT '',
    artists TEXT NOT NULL,
    album TEXT,
    duration_ms INTEGER NOT NULL,
    listened_ms INTEGER NOT NULL,
    src TEXT NOT NULL DEFAULT 'api',
    PRIMARY KEY (played_at, track_id)
) WITHOUT ROWID;
INSERT INTO spotify_plays_new (played_at, track_id, title, artist, artists, album, duration_ms, listened_ms, src)
SELECT played_at, track_id, title,
       CASE WHEN artists LIKE 'Tyler, The Creator%' THEN 'Tyler, The Creator'
            WHEN instr(artists, ', ') > 0 THEN substr(artists, 1, instr(artists, ', ') - 1)
            ELSE artists END,
       artists, album, duration_ms, listened_ms, src
FROM spotify_plays;
DROP TABLE spotify_plays;
ALTER TABLE spotify_plays_new RENAME TO spotify_plays;
