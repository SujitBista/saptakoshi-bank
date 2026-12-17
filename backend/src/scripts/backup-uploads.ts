import "dotenv/config";

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { backupDestinationLabel, getBackupTarget } from "../services/backup-destination";
import { uploadRemoteBackup } from "../services/remote-backup";
import { backupUploads } from "../services/upload-backup";

backupUploadsFromSavedDestination()
  .then((result) => {
    console.log(`Backup created: ${result.zipPath}`);
    console.log(`${result.fileCount} file(s) archived.`);
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Upload backup failed";
    console.error(`Upload backup failed: ${message}`);
    process.exit(1);
  });

async function backupUploadsFromSavedDestination() {
  const target = await readSavedTarget();
  if (target.kind === "local") {
    return backupUploads({
      backupDir: target.destinationPath,
      requireExistingBackupDir: true,
    });
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "saptakoshi-backup-"));
  try {
    const result = await backupUploads({
      backupDir: tempDir,
      requireExistingBackupDir: true,
    });
    await uploadRemoteBackup(target, result.zipPath);
    const location = backupDestinationLabel({
      kind: "remote",
      host: target.host,
      port: target.port,
      remotePath: target.remotePath,
      username: target.username,
      hasPassword: true,
    });
    return {
      zipPath: `${location}/${path.basename(result.zipPath)}`,
      fileCount: result.fileCount,
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

async function readSavedTarget() {
  try {
    const target = await getBackupTarget();
    if (!target) {
      throw new Error("Save a backup destination before creating a backup.");
    }
    return target;
  } catch (error) {
    if (isUndefinedTable(error)) {
      throw new Error(
        "Backup settings table is missing. Run database migrations and try again."
      );
    }
    throw error;
  }
}

function isUndefinedTable(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && "code" in error && error.code === "42P01"
  );
}
