-- Aggregate counts only. The empty slug represents a link opening.
CREATE TABLE IF NOT EXISTS collection_totals (
  collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  slug TEXT NOT NULL,
  n INTEGER NOT NULL,
  first_day INTEGER NOT NULL,
  first_month INTEGER NOT NULL,
  first_ever INTEGER NOT NULL,
  PRIMARY KEY(collection_id, day, slug)
) WITHOUT ROWID;
