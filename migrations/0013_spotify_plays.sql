-- Every track Spotify reports as played, logged by a cron. The Web API has no "total listening time",
-- so it is summed from these rows. listened_ms is what was actually heard (a skipped track counts less than its length).
CREATE TABLE IF NOT EXISTS spotify_plays (
    played_at INTEGER NOT NULL,
    track_id TEXT NOT NULL,
    title TEXT NOT NULL,
    artists TEXT NOT NULL,
    album TEXT,
    duration_ms INTEGER NOT NULL,
    listened_ms INTEGER NOT NULL,
    PRIMARY KEY (played_at, track_id)
);
