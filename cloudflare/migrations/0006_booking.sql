-- How many visitors opened a card's booking page ("Book a meeting").
ALTER TABLE cards ADD COLUMN booking_opens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE daily_stats ADD COLUMN booking_opens INTEGER NOT NULL DEFAULT 0;
