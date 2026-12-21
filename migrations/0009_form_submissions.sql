-- Replies from the `::form` content block. `form` is the block's id, `page` the slug it was sent from.
CREATE TABLE IF NOT EXISTS form_submissions (
  id TEXT PRIMARY KEY,
  form TEXT NOT NULL,
  page TEXT,
  name TEXT,
  email TEXT,
  message TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS form_submissions_created ON form_submissions (created_at DESC);
