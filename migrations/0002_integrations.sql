-- Connected OAuth accounts (GitHub: many, Spotify: one). Managed from /admin/settings.
CREATE TABLE IF NOT EXISTS integrations (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL CHECK (provider IN ('github', 'spotify')),
    external_id TEXT NOT NULL,
    login TEXT NOT NULL,
    name TEXT,
    avatar_url TEXT,
    access_token TEXT NOT NULL,
    refresh_token TEXT,
    scope TEXT,
    expires_at INTEGER,
    created_at INTEGER NOT NULL,
    UNIQUE (provider, external_id)
);
CREATE INDEX IF NOT EXISTS integrations_provider ON integrations (provider, created_at);
