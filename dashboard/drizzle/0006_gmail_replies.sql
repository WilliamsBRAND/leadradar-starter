CREATE TABLE IF NOT EXISTS gmail_replies (
  workspace TEXT NOT NULL,
  id TEXT NOT NULL,
  thread TEXT NOT NULL,
  sender TEXT NOT NULL,
  received_at TEXT NOT NULL,
  auto INTEGER NOT NULL,
  outcome TEXT NOT NULL,
  summary TEXT NOT NULL,
  PRIMARY KEY (workspace,id)
);
