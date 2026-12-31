-- 挑戦状: one question a player asks a friend, with the player's own answer to beat. id is the link's secret.
CREATE TABLE challenges (
  id TEXT PRIMARY KEY,
  pid TEXT NOT NULL,
  day INTEGER NOT NULL,
  edition INTEGER NOT NULL,
  qi INTEGER NOT NULL,
  ans TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (pid, day, edition, qi)
);

-- What each friend answered. ans null: gave up. res: win | lose | same | draw, as the friend saw it.
CREATE TABLE challenge_replies (
  cid TEXT NOT NULL,
  pid TEXT NOT NULL,
  ans TEXT,
  res TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (cid, pid)
);
