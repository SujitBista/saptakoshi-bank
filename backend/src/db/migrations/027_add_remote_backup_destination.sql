ALTER TABLE backup_settings
  ADD COLUMN destination_kind TEXT NOT NULL DEFAULT 'local',
  ADD COLUMN host TEXT,
  ADD COLUMN port INTEGER,
  ADD COLUMN remote_path TEXT,
  ADD COLUMN username TEXT,
  ADD COLUMN password_ciphertext TEXT,
  ADD COLUMN host_fingerprint TEXT;

ALTER TABLE backup_settings
  ALTER COLUMN destination_path DROP NOT NULL;

ALTER TABLE backup_settings
  ADD CONSTRAINT backup_settings_destination_check CHECK (
    (
      destination_kind = 'local'
      AND destination_path IS NOT NULL
    )
    OR
    (
      destination_kind = 'remote'
      AND host IS NOT NULL
      AND port IS NOT NULL
      AND remote_path IS NOT NULL
      AND username IS NOT NULL
      AND password_ciphertext IS NOT NULL
      AND host_fingerprint IS NOT NULL
    )
  );
