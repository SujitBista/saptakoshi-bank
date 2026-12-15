export interface UploadBackup {
  fileName: string;
  fileSize: number;
  createdAt: string;
}

export interface UploadBackupListResponse {
  backups: UploadBackup[];
}

export interface UploadBackupCreated extends UploadBackup {
  fileCount: number;
}

export interface UploadBackupCreatedResponse {
  backup: UploadBackupCreated;
}
