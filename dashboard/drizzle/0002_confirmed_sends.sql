CREATE TABLE confirmed_sends (
  id TEXT PRIMARY KEY NOT NULL, thread TEXT NOT NULL, recipient TEXT NOT NULL,
  step INTEGER NOT NULL, contacted_at TEXT NOT NULL, recorded_at TEXT NOT NULL
);
