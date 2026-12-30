-- One row per player per day. answers: JSON array of 7 entries, each null (not reached yet)
-- or {"a": accepted answer or null for a pass, "d": squares moved, "raw": what was typed}.
CREATE TABLE plays (
  day INTEGER NOT NULL,
  pid TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  answers TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (day, pid)
);
CREATE INDEX plays_day_done ON plays (day, done, total);

-- How many players gave each answer to a question. ans '' counts everyone who finished the question, passes included.
CREATE TABLE tally (
  qid TEXT NOT NULL,
  ans TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (qid, ans)
);

-- Answers that were not on a question's list and have been judged once. verdict: ok | no.
-- display: for ok, the answer it counts as (an answer on the list, or a new one).
CREATE TABLE judged (
  qid TEXT NOT NULL,
  norm TEXT NOT NULL,
  verdict TEXT NOT NULL,
  display TEXT,
  raw TEXT NOT NULL,
  model TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (qid, norm)
);

-- 👍 (1) / 👎 (-1) on a question.
CREATE TABLE votes (
  qid TEXT NOT NULL,
  pid TEXT NOT NULL,
  v INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (qid, pid)
);

-- 「これも正解では？」: a player says a rejected answer should count. status: open | accepted | rejected.
CREATE TABLE appeals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  qid TEXT NOT NULL,
  norm TEXT NOT NULL,
  raw TEXT NOT NULL,
  pid TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  UNIQUE (qid, norm, pid)
);

-- Questions sent in by players. status: new | used | dropped.
CREATE TABLE suggestions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject TEXT,
  question TEXT NOT NULL,
  answers TEXT,
  name TEXT,
  pref TEXT,
  ip_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at INTEGER NOT NULL
);

-- Rate limits and daily caps.
CREATE TABLE counters (
  key TEXT PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 0
);
