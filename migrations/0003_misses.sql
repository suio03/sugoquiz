-- Typed answers that are neither on a question's list nor judged yet. Read daily and settled by hand:
-- a row added to `judged` (verdict 'ok' with display, or 'ng') decides the answer for everyone from then on.
CREATE TABLE misses (
  qid TEXT NOT NULL,
  norm TEXT NOT NULL,
  raw TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 1,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (qid, norm)
);
