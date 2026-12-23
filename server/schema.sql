-- Safe to run again on every deploy: only ever add to this file.
CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  family TEXT NOT NULL,
  nick TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  card TEXT NOT NULL,
  seen INTEGER NOT NULL,
  UNIQUE (family, nick)
);
-- One row per member, game and week. Week 0 holds best scores from before joining.
CREATE TABLE IF NOT EXISTS scores (
  member TEXT NOT NULL,
  board TEXT NOT NULL,
  week INTEGER NOT NULL,
  score INTEGER NOT NULL,
  PRIMARY KEY (member, board, week)
);
CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY,
  sender TEXT NOT NULL,
  receiver TEXT NOT NULL,
  kind TEXT NOT NULL,
  at INTEGER NOT NULL,
  taken INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS visits_by_receiver ON visits (receiver, taken, at);
-- Counts tries to create or join per hashed address and day, to stop guessing.
CREATE TABLE IF NOT EXISTS tries (
  who TEXT PRIMARY KEY,
  day INTEGER NOT NULL,
  count INTEGER NOT NULL
);
