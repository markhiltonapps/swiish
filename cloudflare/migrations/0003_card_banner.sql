-- Card banner: its own colour (NULL = follow the theme colour) and an optional image.
ALTER TABLE cards ADD COLUMN banner_color TEXT;
ALTER TABLE cards ADD COLUMN cover TEXT;   -- data: URL (resized client-side) or https URL
