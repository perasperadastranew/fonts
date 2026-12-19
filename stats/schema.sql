-- Счётчики, без сырых событий или записей о конкретном посетителе.
CREATE TABLE IF NOT EXISTS totals (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  item TEXT NOT NULL,
  n INTEGER NOT NULL,
  first_month INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, event, item)
) WITHOUT ROWID;
