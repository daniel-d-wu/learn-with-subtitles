-- The flag inbox's database (worker.js). Days only, no times: two flags sent together must not be recognizable as one person's.
CREATE TABLE IF NOT EXISTS flags (
  id TEXT PRIMARY KEY,
  received TEXT NOT NULL,          -- day it came in
  changed TEXT NOT NULL,           -- day of the last change (reason, note, handled)
  data TEXT NOT NULL,              -- the flag as JSON, checked by valid()
  handled TEXT,                    -- day we looked at it
  fixed_in TEXT                    -- the Lomb version that fixes it, or ''
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS flags_changed ON flags (changed, id);
-- Ids of deleted flags, so that our own copy is deleted too.
CREATE TABLE IF NOT EXISTS gone (id TEXT PRIMARY KEY, day TEXT NOT NULL) WITHOUT ROWID;
