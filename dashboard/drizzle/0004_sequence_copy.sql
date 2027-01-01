CREATE TABLE IF NOT EXISTS sequence_copy (
  step TEXT NOT NULL,
  state TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  version TEXT NOT NULL,
  PRIMARY KEY (step, state)
);
