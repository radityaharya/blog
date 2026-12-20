-- Optional case-study markdown for a project. Split on "## " headings into sections on the project page.
ALTER TABLE projects ADD COLUMN body TEXT NOT NULL DEFAULT '';
