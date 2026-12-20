-- /about is now structured content (settings key 'about'), not a markdown page.
DELETE FROM pages WHERE slug = 'about';
