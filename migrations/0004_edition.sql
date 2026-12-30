-- Which set of the day's questions a game was begun with: 1, or 2 when they were replaced during the day.
ALTER TABLE plays ADD COLUMN edition INTEGER NOT NULL DEFAULT 1;
