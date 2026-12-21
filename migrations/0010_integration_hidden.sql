-- Hide a connected account's handle and avatar on the public site. Its numbers still count.
ALTER TABLE integrations ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
