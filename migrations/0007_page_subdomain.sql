-- A CMS page can be served at the root of its own subdomain (e.g. vaulty.radityaharya.com).
ALTER TABLE pages ADD COLUMN subdomain TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_pages_subdomain ON pages (subdomain) WHERE subdomain IS NOT NULL;
