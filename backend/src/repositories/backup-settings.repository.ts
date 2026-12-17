import { query } from "../config/database";

export interface BackupSettingsRow {
  destination_kind: string;
  destination_path: string | null;
  host: string | null;
  port: number | null;
  remote_path: string | null;
  username: string | null;
  password_ciphertext: string | null;
  host_fingerprint: string | null;
}

export interface BackupSettingsWrite {
  destinationKind: "local" | "remote";
  destinationPath: string | null;
  host: string | null;
  port: number | null;
  remotePath: string | null;
  username: string | null;
  passwordCiphertext: string | null;
  hostFingerprint: string | null;
}

export async function findBackupSettings(): Promise<BackupSettingsRow | null> {
  const rows = await query<BackupSettingsRow>(
    `SELECT destination_kind, destination_path, host, port, remote_path, username,
            password_ciphertext, host_fingerprint
     FROM backup_settings
     WHERE id = 1`
  );
  return rows[0] ?? null;
}

export async function saveBackupSettings(settings: BackupSettingsWrite): Promise<void> {
  await query(
    `INSERT INTO backup_settings (
       id,
       destination_kind,
       destination_path,
       host,
       port,
       remote_path,
       username,
       password_ciphertext,
       host_fingerprint,
       updated_at
     )
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, NOW())
     ON CONFLICT (id) DO UPDATE
     SET destination_kind = EXCLUDED.destination_kind,
         destination_path = EXCLUDED.destination_path,
         host = EXCLUDED.host,
         port = EXCLUDED.port,
         remote_path = EXCLUDED.remote_path,
         username = EXCLUDED.username,
         password_ciphertext = EXCLUDED.password_ciphertext,
         host_fingerprint = EXCLUDED.host_fingerprint,
         updated_at = NOW()`,
    [
      settings.destinationKind,
      settings.destinationPath,
      settings.host,
      settings.port,
      settings.remotePath,
      settings.username,
      settings.passwordCiphertext,
      settings.hostFingerprint,
    ]
  );
}
