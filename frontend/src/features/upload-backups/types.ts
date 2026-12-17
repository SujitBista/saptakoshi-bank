export interface UploadBackup {
  fileName: string;
  fileSize: number;
  createdAt: string;
}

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

export interface UploadBackupListResponse {
  destination: BackupDestination | null;
  backups: UploadBackup[];
  warning?: string;
}

export interface BackupDestinationResponse {
  destination: BackupDestination;
}

export type BackupDestinationInput =
  | {
      kind: "local";
      destinationPath: string;
    }
  | {
      kind: "remote";
      host: string;
      port?: number;
      remotePath: string;
      username: string;
      password?: string;
    };

export interface UploadBackupCreated extends UploadBackup {
  fileCount: number;
  destinationPath: string;
}

export interface UploadBackupCreatedResponse {
  backup: UploadBackupCreated;
}
