-- Page views, one row per page a visitor opens. Pruned automatically after the retention window.
CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    host TEXT NOT NULL,
    path TEXT NOT NULL,
    referrer TEXT,
    ip TEXT,
    country TEXT,
    region TEXT,
    city TEXT,
    lat REAL,
    lon REAL,
    tz TEXT,
    asn INTEGER,
    org TEXT,
    colo TEXT,
    lang TEXT,
    browser TEXT,
    os TEXT,
    device TEXT,
    bot INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS visits_at ON visits (at DESC);
CREATE INDEX IF NOT EXISTS visits_ip ON visits (ip, at DESC);
