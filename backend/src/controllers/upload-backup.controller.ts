import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Request, Response } from "express";
import {
  backupDestinationLabel,
  getBackupTarget,
  getSavedBackupDestination,
  setBackupDestination,
  type BackupDestinationInput,
  type BackupTarget,
} from "../services/backup-destination";
import {
  downloadRemoteBackup,
  listRemoteBackups,
  uploadRemoteBackup,
} from "../services/remote-backup";
import {
  backupUploads,
  listUploadBackups,
  resolveUploadBackupFile,
} from "../services/upload-backup";

const MISSING_SETTINGS_TABLE =
  "Backup settings table is missing. Run database migrations and try again.";
const SAVE_DESTINATION_MESSAGE = "Save a backup destination before creating a backup.";

export async function getUploadBackups(_req: Request, res: Response): Promise<void> {
  try {
    const destination = await getSavedBackupDestination();
    if (!destination) {
      res.json({ destination: null, backups: [] });
      return;
    }

    try {
      const target = await getBackupTarget();
      const backups = target ? await listBackups(target) : [];
      res.json({ destination, backups });
    } catch (error) {
      res.json({
        destination,
        backups: [],
        warning: errorMessage(error, "Unable to read the backup folder."),
      });
    }
  } catch (error) {
    if (sendMissingTable(res, error)) {
      return;
    }
    res.status(500).json({ error: errorMessage(error, "Unable to load backups.") });
  }
}

export async function putBackupDestination(req: Request, res: Response): Promise<void> {
  const input = readDestinationInput(req.body);
  if (!input) {
    res.status(400).json({ error: "Choose a backup destination." });
    return;
  }

  try {
    const destination = await setBackupDestination(input);
    res.json({ destination });
  } catch (error) {
    if (sendMissingTable(res, error)) {
      return;
    }
    res.status(400).json({ error: errorMessage(error, "Unable to save the backup destination.") });
  }
}

export async function postUploadBackup(_req: Request, res: Response): Promise<void> {
  try {
    const target = await getBackupTarget();
    if (!target) {
      res.status(400).json({ error: SAVE_DESTINATION_MESSAGE });
      return;
    }

    if (target.kind === "local") {
      const result = await backupUploads({
        backupDir: target.destinationPath,
        requireExistingBackupDir: true,
      });
      const stats = await fs.stat(result.zipPath);
      res.status(201).json({
        backup: {
          fileName: path.basename(result.zipPath),
          fileSize: stats.size,
          createdAt: stats.mtime.toISOString(),
          fileCount: result.fileCount,
          destinationPath: target.destinationPath,
        },
      });
      return;
    }

    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "saptakoshi-backup-"));
    try {
      const result = await backupUploads({
        backupDir: tempDir,
        requireExistingBackupDir: true,
      });
      await uploadRemoteBackup(target, result.zipPath);
      const stats = await fs.stat(result.zipPath);
      res.status(201).json({
        backup: {
          fileName: path.basename(result.zipPath),
          fileSize: stats.size,
          createdAt: stats.mtime.toISOString(),
          fileCount: result.fileCount,
          destinationPath: backupDestinationLabel({
            kind: "remote",
            host: target.host,
            port: target.port,
            remotePath: target.remotePath,
            username: target.username,
            hasPassword: true,
          }),
        },
      });
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  } catch (error) {
    if (sendMissingTable(res, error)) {
      return;
    }
    res.status(400).json({ error: errorMessage(error, "Upload backup failed.") });
  }
}

export async function downloadUploadBackup(req: Request, res: Response): Promise<void> {
  const fileName = readParam(req.params.fileName);
  if (!fileName) {
    res.status(404).json({ error: "Backup file was not found." });
    return;
  }

  try {
    const target = await getBackupTarget();
    if (!target) {
      res.status(404).json({ error: "Backup file was not found." });
      return;
    }

    if (target.kind === "local") {
      const file = await resolveUploadBackupFile(fileName, target.destinationPath);
      res.download(file.absolutePath, file.fileName, (error) => {
        if (!error || res.headersSent) {
          return;
        }
        res.status(404).json({ error: "Backup file was not found." });
      });
      return;
    }

    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "saptakoshi-backup-download-"));
    const localPath = path.join(tempDir, fileName);
    try {
      await downloadRemoteBackup(target, fileName, localPath);
    } catch (error) {
      await fs.rm(tempDir, { recursive: true, force: true });
      throw error;
    }

    res.download(localPath, fileName, () => {
      void fs.rm(tempDir, { recursive: true, force: true });
    });
  } catch (error) {
    if (sendMissingTable(res, error)) {
      return;
    }
    const message = errorMessage(error, "Unable to download backup.");
    if (message === "Backup file was not found.") {
      res.status(404).json({ error: "Backup file was not found." });
      return;
    }
    if (isDestinationError(message)) {
      res.status(400).json({ error: message });
      return;
    }
    res.status(500).json({ error: "Unable to download backup." });
  }
}

async function listBackups(target: BackupTarget) {
  if (target.kind === "local") {
    return listUploadBackups(target.destinationPath);
  }
  return listRemoteBackups(target);
}

function readDestinationInput(body: unknown): BackupDestinationInput | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const record = body as Record<string, unknown>;
  if (record.kind === "local") {
    return {
      kind: "local",
      destinationPath: typeof record.destinationPath === "string" ? record.destinationPath : "",
    };
  }
  if (record.kind === "remote") {
    return {
      kind: "remote",
      host: typeof record.host === "string" ? record.host : "",
      port: record.port,
      remotePath: typeof record.remotePath === "string" ? record.remotePath : "",
      username: typeof record.username === "string" ? record.username : "",
      password: typeof record.password === "string" ? record.password : undefined,
    };
  }
  return null;
}

function readParam(value: string | string[] | undefined): string | null {
  const fileName = Array.isArray(value) ? value[0] : value;
  return fileName?.trim() ? fileName : null;
}

function sendMissingTable(res: Response, error: unknown): boolean {
  if (!isUndefinedTable(error)) {
    return false;
  }
  res.status(500).json({ error: MISSING_SETTINGS_TABLE });
  return true;
}

function isUndefinedTable(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && "code" in error && error.code === "42P01"
  );
}

function isDestinationError(message: string): boolean {
  return (
    message.startsWith("Backup ") ||
    message.startsWith("The backup") ||
    message.startsWith("Unable to connect") ||
    message.startsWith("Enter ") ||
    message.startsWith("Saved backup") ||
    message.startsWith("Save ")
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
