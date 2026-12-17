CREATE TABLE backup_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  destination_path TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
