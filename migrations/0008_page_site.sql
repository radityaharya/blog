-- Branding, hero, nav and footer for a page served on its own subdomain (JSON, see PageSite in src/lib/types.ts).
ALTER TABLE pages ADD COLUMN site TEXT;
