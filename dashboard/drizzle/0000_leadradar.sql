CREATE TABLE snapshots (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE outcomes (lead TEXT PRIMARY KEY, outcome TEXT NOT NULL);
