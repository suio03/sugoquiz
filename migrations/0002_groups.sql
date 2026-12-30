-- 組: a few people who play the same daily questions and compare. id is the secret in the invite link.
CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- One row per player per group. name: the nickname shown to the group. piece: the sticker that stands on the map.
CREATE TABLE members (
  gid TEXT NOT NULL,
  pid TEXT NOT NULL,
  name TEXT NOT NULL,
  piece TEXT NOT NULL,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (gid, pid)
);
CREATE INDEX members_pid ON members (pid);
