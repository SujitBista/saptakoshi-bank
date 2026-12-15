import fs from "node:fs/promises";
import path from "node:path";
import type { Request, Response } from "express";
import {
  backupUploads,
  listUploadBackups,
  resolveUploadBackupFile,
} from "../services/upload-backup";

export async function getUploadBackups(_req: Request, res: Response): Promise<void> {
  try {
    const backups = await listUploadBackups();
    res.json({ backups });
  } catch (error) {
    res.status(500).json({ error: errorMessage(error, "Unable to load backups.") });
  }
}

export async function postUploadBackup(_req: Request, res: Response): Promise<void> {
  try {
    const result = await backupUploads();
    const stats = await fs.stat(result.zipPath);
    res.status(201).json({
      backup: {
        fileName: path.basename(result.zipPath),
        fileSize: stats.size,
        createdAt: stats.mtime.toISOString(),
        fileCount: result.fileCount,
      },
    });
  } catch (error) {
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
    const file = await resolveUploadBackupFile(fileName);
    res.download(file.absolutePath, file.fileName, (error) => {
      if (!error || res.headersSent) {
        return;
      }
      res.status(404).json({ error: "Backup file was not found." });
    });
  } catch (error) {
    const message = errorMessage(error, "Unable to download backup.");
    const status = message === "Backup file was not found." ? 404 : 500;
    res.status(status).json({
      error: status === 404 ? "Backup file was not found." : "Unable to download backup.",
    });
  }
}

function readParam(value: string | string[] | undefined): string | null {
  const fileName = Array.isArray(value) ? value[0] : value;
  return fileName?.trim() ? fileName : null;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
