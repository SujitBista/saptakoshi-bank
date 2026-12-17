import {
  findBackupSettings,
  saveBackupSettings,
  type BackupSettingsRow,
} from "../repositories/backup-settings.repository";
import { decryptBackupSecret, encryptBackupSecret } from "./backup-secret";
import {
  formatRemoteBackupLocation,
  parseBackupServerHost,
  parseBackupServerPort,
  parseBackupUsername,
  normalizeRemoteDirectory,
  verifyRemoteBackupDestination,
  type RemoteBackupConnection,
} from "./remote-backup";
import { resolveExistingBackupDirectory } from "./upload-backup";

export interface LocalBackupDestination {
  kind: "local";
  destinationPath: string;
}

export interface RemoteBackupDestination {
  kind: "remote";
  host: string;
  port: number;
  remotePath: string;
  username: string;
  hasPassword: true;
}

export type BackupDestination = LocalBackupDestination | RemoteBackupDestination;

export type BackupTarget =
  | LocalBackupDestination
  | (RemoteBackupConnection & { kind: "remote" });

export type BackupDestinationInput =
  | { kind: "local"; destinationPath: string }
  | {
      kind: "remote";
      host: string;
      port?: unknown;
      remotePath: string;
      username: string;
      password?: string;
    };

export function backupDestinationLabel(destination: BackupDestination): string {
  if (destination.kind === "local") {
    return destination.destinationPath;
  }
  return formatRemoteBackupLocation(destination.host, destination.remotePath);
}

export async function getSavedBackupDestination(): Promise<BackupDestination | null> {
  const row = await findBackupSettings();
  if (!row) {
    return null;
  }
  return toPublicDestination(row);
}

export async function getBackupTarget(): Promise<BackupTarget | null> {
  const row = await findBackupSettings();
  if (!row) {
    return null;
  }
  if (row.destination_kind === "local") {
    if (!row.destination_path) {
      throw new Error("Save a backup destination before creating a backup.");
    }
    return { kind: "local", destinationPath: row.destination_path };
  }
  return remoteTargetFromRow(row);
}

export async function setBackupDestination(
  input: BackupDestinationInput
): Promise<BackupDestination> {
  if (input.kind === "local") {
    const destinationPath = await resolveExistingBackupDirectory(input.destinationPath);
    await saveBackupSettings({
      destinationKind: "local",
      destinationPath,
      host: null,
      port: null,
      remotePath: null,
      username: null,
      passwordCiphertext: null,
      hostFingerprint: null,
    });
    return { kind: "local", destinationPath };
  }

  const host = parseBackupServerHost(input.host);
  const port = parseBackupServerPort(input.port);
  const username = parseBackupUsername(input.username);
  const remotePath = normalizeRemoteDirectory(input.remotePath);
  const password = await resolveRemotePassword(input.password);
  const verified = await verifyRemoteBackupDestination({
    host,
    port,
    username,
    password,
    remotePath,
  });

  await saveBackupSettings({
    destinationKind: "remote",
    destinationPath: null,
    host,
    port,
    remotePath: verified.remotePath,
    username,
    passwordCiphertext: encryptBackupSecret(password),
    hostFingerprint: verified.hostFingerprint,
  });

  return {
    kind: "remote",
    host,
    port,
    remotePath: verified.remotePath,
    username,
    hasPassword: true,
  };
}

async function resolveRemotePassword(password: string | undefined): Promise<string> {
  if (password?.trim()) {
    return password;
  }

  const row = await findBackupSettings();
  if (row?.destination_kind === "remote" && row.password_ciphertext) {
    return decryptBackupSecret(row.password_ciphertext);
  }
  throw new Error("Enter the password for the backup server.");
}

function toPublicDestination(row: BackupSettingsRow): BackupDestination {
  if (row.destination_kind === "local") {
    if (!row.destination_path) {
      throw new Error("Save a backup destination before creating a backup.");
    }
    return { kind: "local", destinationPath: row.destination_path };
  }
  const target = remoteFields(row);
  return {
    kind: "remote",
    host: target.host,
    port: target.port,
    remotePath: target.remotePath,
    username: target.username,
    hasPassword: true,
  };
}

function remoteTargetFromRow(row: BackupSettingsRow): BackupTarget {
  const fields = remoteFields(row);
  if (!row.password_ciphertext || !row.host_fingerprint) {
    throw new Error("Save the destination server again.");
  }
  return {
    kind: "remote",
    host: fields.host,
    port: fields.port,
    username: fields.username,
    remotePath: fields.remotePath,
    password: decryptBackupSecret(row.password_ciphertext),
    expectedFingerprint: row.host_fingerprint,
  };
}

function remoteFields(row: BackupSettingsRow): {
  host: string;
  port: number;
  remotePath: string;
  username: string;
} {
  if (!row.host || !row.remote_path || !row.username || row.port === null) {
    throw new Error("Save the destination server again.");
  }
  return {
    host: row.host,
    port: Number(row.port),
    remotePath: row.remote_path,
    username: row.username,
  };
}
