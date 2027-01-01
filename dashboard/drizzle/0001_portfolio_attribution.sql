CREATE TABLE portfolio_events (
  lead TEXT NOT NULL, step INTEGER NOT NULL, kind TEXT NOT NULL, session TEXT NOT NULL, seen_at TEXT NOT NULL,
  PRIMARY KEY (lead, step, kind, session)
);
