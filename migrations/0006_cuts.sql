-- 白星 or 黒星: the squares of the finisher in the middle of a day. A player at or over it won that day's bout.
-- Written once, when a day can no longer change (two days after it began).
CREATE TABLE cuts (
  day INTEGER PRIMARY KEY,
  cut INTEGER NOT NULL
);
