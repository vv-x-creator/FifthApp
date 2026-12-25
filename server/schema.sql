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
-- Phones that want notifications. The id is a hash of the address.
CREATE TABLE IF NOT EXISTS phones (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  language TEXT NOT NULL,
  name TEXT NOT NULL,
  "offset" INTEGER NOT NULL,
  member TEXT,
  seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS phones_by_member ON phones (member);
-- Notifications to come. Keys start with plan: for reminders, visit: for visits and challenge: for a week won.
CREATE TABLE IF NOT EXISTS notes (
  phone TEXT NOT NULL,
  key TEXT NOT NULL,
  kind TEXT NOT NULL,
  who TEXT NOT NULL,
  due INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (phone, key)
);
CREATE INDEX IF NOT EXISTS notes_by_due ON notes (due);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- Games won per member and week, and the family's goal for each week. Done is when it was reached.
CREATE TABLE IF NOT EXISTS wins (
  member TEXT NOT NULL,
  week INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (member, week)
);
CREATE TABLE IF NOT EXISTS challenges (
  family TEXT NOT NULL,
  week INTEGER NOT NULL,
  goal INTEGER NOT NULL,
  done INTEGER,
  PRIMARY KEY (family, week)
);
-- Pets in a relative's care. Needs and log are JSON. Cancelled means the owner changed their mind before an answer.
CREATE TABLE IF NOT EXISTS stays (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  carer TEXT NOT NULL,
  status TEXT NOT NULL,
  at INTEGER NOT NULL,
  needs TEXT NOT NULL,
  log TEXT NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS stays_by_owner ON stays (owner, at);
CREATE INDEX IF NOT EXISTS stays_by_carer ON stays (carer, status);
-- Contests: a score to beat, and what the one who was dared got. Seen means that the sender knows the result.
CREATE TABLE IF NOT EXISTS duels (
  id TEXT PRIMARY KEY,
  sender TEXT NOT NULL,
  receiver TEXT NOT NULL,
  game TEXT NOT NULL,
  score INTEGER NOT NULL,
  at INTEGER NOT NULL,
  answer INTEGER,
  answered INTEGER,
  seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS duels_by_receiver ON duels (receiver, at);
CREATE INDEX IF NOT EXISTS duels_by_sender ON duels (sender, at);
-- Something built together over some weekends: games played per member, and the family's goal. Works like wins and challenges.
CREATE TABLE IF NOT EXISTS parts (
  member TEXT NOT NULL,
  week INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (member, week)
);
CREATE TABLE IF NOT EXISTS weekends (
  family TEXT NOT NULL,
  week INTEGER NOT NULL,
  goal INTEGER NOT NULL,
  done INTEGER,
  PRIMARY KEY (family, week)
);
-- Ready-made greetings between relatives.
CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  sender TEXT NOT NULL,
  receiver TEXT NOT NULL,
  text TEXT NOT NULL,
  at INTEGER NOT NULL,
  taken INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS cards_by_receiver ON cards (receiver, taken, at);
-- Balls thrown back and forth. One per pair, whose ids are in order. Turn is who it's on its way to.
CREATE TABLE IF NOT EXISTS balls (
  one TEXT NOT NULL,
  two TEXT NOT NULL,
  turn TEXT NOT NULL,
  count INTEGER NOT NULL,
  best INTEGER NOT NULL,
  moves INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (one, two)
);
CREATE INDEX IF NOT EXISTS balls_by_two ON balls (two);
-- Copies of games, which only the player's own code opens. The id is a hash of what the phone sends.
CREATE TABLE IF NOT EXISTS backups (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  data TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS backups_by_at ON backups (at);
-- Friends from different families. One row per pair, whose ids are in order.
CREATE TABLE IF NOT EXISTS friendships (
  one TEXT NOT NULL,
  two TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (one, two)
);
CREATE INDEX IF NOT EXISTS friendships_by_two ON friendships (two);
-- Codes that make friends. Each member has one at most, and it works once.
CREATE TABLE IF NOT EXISTS friend_codes (
  member TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  at INTEGER NOT NULL
);
-- Whose home each pet is visiting, or visited last.
CREATE TABLE IF NOT EXISTS presence (
  member TEXT PRIMARY KEY,
  host TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS presence_by_host ON presence (host, at);
-- Waves and the like between a host and a visitor, for a few minutes.
CREATE TABLE IF NOT EXISTS acts (
  id TEXT PRIMARY KEY,
  sender TEXT NOT NULL,
  receiver TEXT NOT NULL,
  kind TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS acts_by_receiver ON acts (receiver, at);
-- What has happened in each family. The latest of each kind for a member or a game is enough.
CREATE TABLE IF NOT EXISTS news (
  family TEXT NOT NULL,
  key TEXT NOT NULL,
  member TEXT NOT NULL,
  kind TEXT NOT NULL,
  detail TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (family, key)
);
CREATE TABLE IF NOT EXISTS weather (
  town TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  temp INTEGER NOT NULL,
  at INTEGER NOT NULL,
  tried INTEGER NOT NULL
);
-- What the members of a family have written and drawn to each other, for a month.
CREATE TABLE IF NOT EXISTS wall (
  id TEXT PRIMARY KEY,
  family TEXT NOT NULL,
  member TEXT NOT NULL,
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS wall_by_family ON wall (family, at);
CREATE TABLE IF NOT EXISTS hearts (
  post TEXT NOT NULL,
  member TEXT NOT NULL,
  PRIMARY KEY (post, member)
);
-- Pictures that go with postcards, until they've been received.
CREATE TABLE IF NOT EXISTS drawings (
  id TEXT PRIMARY KEY,
  art TEXT NOT NULL
);
-- The drawing each member has in a week's contest, and the best one, framed for the week after.
CREATE TABLE IF NOT EXISTS contest (
  family TEXT NOT NULL,
  week INTEGER NOT NULL,
  member TEXT NOT NULL,
  post TEXT NOT NULL,
  PRIMARY KEY (family, week, member)
);
CREATE TABLE IF NOT EXISTS frames (
  family TEXT NOT NULL,
  week INTEGER NOT NULL,
  post TEXT NOT NULL,
  member TEXT NOT NULL,
  art TEXT NOT NULL,
  PRIMARY KEY (family, week)
);
-- Month and day only, from those who want to tell.
CREATE TABLE IF NOT EXISTS birthdays (
  member TEXT PRIMARY KEY,
  day TEXT NOT NULL
);
-- The family's stories. A finished one has a row here, and the one after it is being written.
CREATE TABLE IF NOT EXISTS stories (
  family TEXT NOT NULL,
  n INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (family, n)
);
CREATE TABLE IF NOT EXISTS pages (
  id TEXT PRIMARY KEY,
  family TEXT NOT NULL,
  story INTEGER NOT NULL,
  page INTEGER NOT NULL,
  member TEXT NOT NULL,
  text TEXT NOT NULL,
  art TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pages_by_family ON pages (family, story);
-- The vegetable garden: how many days each has watered it this year, and the last of them.
CREATE TABLE IF NOT EXISTS watering (
  family TEXT NOT NULL,
  year INTEGER NOT NULL,
  member TEXT NOT NULL,
  count INTEGER NOT NULL,
  day INTEGER NOT NULL,
  PRIMARY KEY (family, year, member)
);
-- Easter eggs found by each, and how many of them on the last day.
CREATE TABLE IF NOT EXISTS eggs (
  family TEXT NOT NULL,
  year INTEGER NOT NULL,
  member TEXT NOT NULL,
  count INTEGER NOT NULL,
  day INTEGER NOT NULL,
  today INTEGER NOT NULL,
  PRIMARY KEY (family, year, member)
);
-- How many notifications each phone has had on its latest day of them, and when the last one came.
CREATE TABLE IF NOT EXISTS pushes (
  phone TEXT PRIMARY KEY,
  day INTEGER NOT NULL,
  count INTEGER NOT NULL,
  last INTEGER NOT NULL
);
