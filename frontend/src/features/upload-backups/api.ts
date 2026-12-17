import { ApiError, apiClient, getApiBaseUrl } from "@/lib/api-client";
import { getToken } from "@/lib/auth";
import type {
  BackupDestination,
  BackupDestinationInput,
  BackupDestinationResponse,
  UploadBackupCreated,
  UploadBackupCreatedResponse,
  UploadBackupListResponse,
} from "@/features/upload-backups/types";

export async function fetchUploadBackups(): Promise<UploadBackupListResponse> {
  return apiClient<UploadBackupListResponse>("/api/admin/upload-backups", {
    token: getToken(),
  });
}

export async function saveBackupDestination(
  input: BackupDestinationInput
): Promise<BackupDestination> {
  const response = await apiClient<BackupDestinationResponse>(
    "/api/admin/upload-backups/destination",
    {
      method: "PUT",
      token: getToken(),
      body: input,
    }
  );
  return response.destination;
}

export function backupDestinationLabel(destination: BackupDestination | null): string | null {
  if (!destination) {
    return null;
  }
  if (destination.kind === "local") {
    return destination.destinationPath;
  }
  const host = destination.host.includes(":") ? `[${destination.host}]` : destination.host;
  return `${host}:${destination.remotePath}`;
}

export async function createUploadBackup(): Promise<UploadBackupCreated> {
  const response = await apiClient<UploadBackupCreatedResponse>("/api/admin/upload-backups", {
    method: "POST",
    token: getToken(),
  });
  return response.backup;
}

export async function downloadUploadBackup(fileName: string): Promise<void> {
  const token = getToken();
  const response = await fetch(
    `${getApiBaseUrl()}/api/admin/upload-backups/${encodeURIComponent(fileName)}/download`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }
  );

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(data?.error ?? "Unable to download backup.", response.status);
  }

  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition");
  const fileNameMatch = disposition?.match(/filename="([^"]+)"/);
  const downloadName = fileNameMatch?.[1] ? decodeURIComponent(fileNameMatch[1]) : fileName;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = downloadName;
  link.click();
  URL.revokeObjectURL(url);
}

export function formatBackupDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function formatBackupFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
