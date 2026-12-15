import "dotenv/config";

import { backupUploads } from "../services/upload-backup";

backupUploads()
  .then((result) => {
    console.log(`Backup created: ${result.zipPath}`);
    console.log(`${result.fileCount} file(s) archived.`);
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Upload backup failed";
    console.error(`Upload backup failed: ${message}`);
    process.exit(1);
  });
