"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import {
  DataListCard,
  DataListCardField,
  DataListCards,
} from "@/components/ui/DataListCard";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/Table";
import {
  backupDestinationLabel,
  createUploadBackup,
  downloadUploadBackup,
  fetchUploadBackups,
  formatBackupDate,
  formatBackupFileSize,
  saveBackupDestination,
} from "@/features/upload-backups/api";
import type { BackupDestination, UploadBackup } from "@/features/upload-backups/types";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { getApiErrorMessage } from "@/lib/api-client";

export function AdminUploadBackupContent() {
  const { user, isReady, handleLogout } = useAdminAuth();
  const [hasMounted, setHasMounted] = useState(false);
  const [backups, setBackups] = useState<UploadBackup[]>([]);
  const [destinationKind, setDestinationKind] = useState<"local" | "remote">("remote");
  const [destinationInput, setDestinationInput] = useState("");
  const [serverHost, setServerHost] = useState("");
  const [serverPort, setServerPort] = useState("22");
  const [serverPath, setServerPath] = useState("");
  const [serverUsername, setServerUsername] = useState("");
  const [serverPassword, setServerPassword] = useState("");
  const [savedDestination, setSavedDestination] = useState<BackupDestination | null>(null);
  const formEditedRef = useRef(false);
  const savedLabel = backupDestinationLabel(savedDestination);
  const canSaveDestination =
    destinationKind === "local"
      ? destinationInput.trim().length > 0
      : serverHost.trim().length > 0 &&
        serverPath.trim().length > 0 &&
        serverUsername.trim().length > 0 &&
        (serverPassword.length > 0 || savedDestination?.kind === "remote");
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingPath, setIsSavingPath] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [downloadingFileName, setDownloadingFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadBackups = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) {
      setIsLoading(true);
    }
    setError(null);

    try {
      const response = await fetchUploadBackups();
      setSavedDestination(response.destination);
      setBackups(response.backups);
      if (!formEditedRef.current) {
        applyDestination(response.destination);
      }
      if (response.warning) {
        setError(response.warning);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to load backups. Please try again."));
    } finally {
      if (!options?.silent) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  useEffect(() => {
    if (!hasMounted || !isReady) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void loadBackups();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [hasMounted, isReady, loadBackups]);

  function applyDestination(destination: BackupDestination | null) {
    if (!destination) {
      return;
    }
    setDestinationKind(destination.kind);
    if (destination.kind === "local") {
      setDestinationInput(destination.destinationPath);
      return;
    }
    setServerHost(destination.host);
    setServerPort(String(destination.port));
    setServerPath(destination.remotePath);
    setServerUsername(destination.username);
    setServerPassword("");
  }

  function markFormEdited() {
    formEditedRef.current = true;
  }

  async function handleSaveDestination(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSavingPath(true);
    setError(null);
    setSuccess(null);

    try {
      const saved =
        destinationKind === "local"
          ? await saveBackupDestination({
              kind: "local",
              destinationPath: destinationInput,
            })
          : await saveBackupDestination({
              kind: "remote",
              host: serverHost,
              port: serverPort.trim() ? Number(serverPort) : undefined,
              remotePath: serverPath,
              username: serverUsername,
              password: serverPassword ? serverPassword : undefined,
            });
      formEditedRef.current = false;
      setSavedDestination(saved);
      applyDestination(saved);
      setSuccess(
        saved.kind === "local"
          ? `Backup folder saved: ${saved.destinationPath}`
          : `Backup server saved: ${saved.host}:${saved.remotePath}`
      );
      await loadBackups({ silent: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to save the backup destination. Please try again."));
    } finally {
      setIsSavingPath(false);
    }
  }

  async function handleCreateBackup() {
    setIsCreating(true);
    setError(null);
    setSuccess(null);

    try {
      const backup = await createUploadBackup();
      setSuccess(
        `Backup saved to ${backup.destinationPath}/${backup.fileName}. ${backup.fileCount} file(s) archived.`
      );
      await loadBackups({ silent: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Upload backup failed. Please try again."));
    } finally {
      setIsCreating(false);
    }
  }

  async function handleDownload(fileName: string) {
    setDownloadingFileName(fileName);
    setError(null);

    try {
      await downloadUploadBackup(fileName);
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to download backup. Please try again."));
    } finally {
      setDownloadingFileName(null);
    }
  }

  if (!hasMounted || !isReady || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-blue-05">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-blue-25 border-t-brand-blue" />
      </div>
    );
  }

  return (
    <AdminLayout userEmail={user.email} userRole={user.role} onLogout={handleLogout}>
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-brand-blue sm:text-2xl">Backups</h1>
            <p className="mt-1 text-sm text-brand-black-75">
              Send a ZIP of the uploaded files to a destination server, or save it in a
              folder on this computer. The original files stay unchanged.
            </p>
          </div>
          <Button
            className="w-full sm:w-auto"
            onClick={() => {
              void handleCreateBackup();
            }}
            disabled={isCreating || !savedLabel}
          >
            {isCreating ? "Creating backup..." : "Create backup"}
          </Button>
        </div>

        <Card className="mb-6">
          <CardHeader
            title="Backup destination"
            description="The folder must already exist. A destination server also needs an account that can write to that folder."
          />
          <CardContent>
            <div className="mb-4 flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant={destinationKind === "remote" ? "primary" : "outline"}
                onClick={() => {
                  markFormEdited();
                  setDestinationKind("remote");
                }}
              >
                Destination server
              </Button>
              <Button
                type="button"
                variant={destinationKind === "local" ? "primary" : "outline"}
                onClick={() => {
                  markFormEdited();
                  setDestinationKind("local");
                }}
              >
                This computer
              </Button>
            </div>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                void handleSaveDestination(event);
              }}
            >
              {destinationKind === "remote" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Server IP address"
                    name="host"
                    value={serverHost}
                    onChange={(event) => {
                      markFormEdited();
                      setServerHost(event.target.value);
                    }}
                    placeholder="192.168.1.10"
                    autoComplete="off"
                    spellCheck={false}
                    disabled={isSavingPath}
                  />
                  <Input
                    label="Port"
                    name="port"
                    value={serverPort}
                    onChange={(event) => {
                      markFormEdited();
                      setServerPort(event.target.value);
                    }}
                    placeholder="22"
                    inputMode="numeric"
                    autoComplete="off"
                    disabled={isSavingPath}
                  />
                  <div className="sm:col-span-2">
                    <Input
                      label="Folder path"
                      name="remotePath"
                      value={serverPath}
                      onChange={(event) => {
                        markFormEdited();
                        setServerPath(event.target.value);
                      }}
                      placeholder="/backups/saptakoshi"
                      autoComplete="off"
                      spellCheck={false}
                      disabled={isSavingPath}
                    />
                  </div>
                  <Input
                    label="Username"
                    name="username"
                    value={serverUsername}
                    onChange={(event) => {
                      markFormEdited();
                      setServerUsername(event.target.value);
                    }}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={isSavingPath}
                  />
                  <Input
                    label="Password"
                    name="password"
                    type="password"
                    value={serverPassword}
                    onChange={(event) => {
                      markFormEdited();
                      setServerPassword(event.target.value);
                    }}
                    placeholder={
                      savedDestination?.kind === "remote" ? "Saved password" : undefined
                    }
                    autoComplete="new-password"
                    disabled={isSavingPath}
                  />
                </div>
              ) : (
                <Input
                  label="Folder path"
                  name="destinationPath"
                  value={destinationInput}
                  onChange={(event) => {
                    markFormEdited();
                    setDestinationInput(event.target.value);
                  }}
                  placeholder="/Volumes/Backup/saptakoshi"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isSavingPath}
                />
              )}
              <Button
                type="submit"
                variant="outline"
                disabled={isSavingPath || !canSaveDestination}
              >
                {isSavingPath ? "Saving..." : "Save destination"}
              </Button>
            </form>
            <p className="mt-3 text-sm text-brand-black-75">
              {destinationKind === "remote"
                ? "The server must accept SFTP. Use its IP address and the full folder path, such as /backups/saptakoshi. Leave the password blank to keep the saved one."
                : "Use the full path of a folder that already exists on this computer, such as /Volumes/Backup/saptakoshi."}
            </p>
          </CardContent>
        </Card>

        {success ? (
          <div
            className="mb-6 break-words rounded-lg border border-brand-green-15 bg-brand-green-05 px-4 py-3 text-sm text-brand-black"
            role="status"
          >
            {success}
          </div>
        ) : null}

        <Card>
          <CardHeader
            title="Saved backups"
            description={
              isLoading
                ? "Loading backups"
                : savedLabel
                  ? `${backups.length} backup${backups.length === 1 ? "" : "s"} in ${savedLabel}`
                  : "Save a backup destination to see backups"
            }
          />
          <CardContent>
            {error ? (
              <div
                className="mb-4 break-words rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                role="alert"
              >
                {error}
              </div>
            ) : null}

            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-blue-25 border-t-brand-blue" />
              </div>
            ) : backups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-brand-black-15 px-6 py-12 text-center">
                <p className="text-sm font-medium text-brand-black">No backups yet</p>
                <p className="mt-1 text-sm text-brand-black-75">
                  {savedLabel
                    ? "Create a backup to save the uploaded files in this destination."
                    : "Save a destination server or a folder on this computer, then create a backup."}
                </p>
              </div>
            ) : (
              <>
                <div className="hidden md:block">
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell>File</TableHeaderCell>
                        <TableHeaderCell>Created</TableHeaderCell>
                        <TableHeaderCell>Size</TableHeaderCell>
                        <TableHeaderCell className="text-right">Action</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {backups.map((backup) => (
                        <TableRow key={backup.fileName}>
                          <TableCell>{backup.fileName}</TableCell>
                          <TableCell>{formatBackupDate(backup.createdAt)}</TableCell>
                          <TableCell>{formatBackupFileSize(backup.fileSize)}</TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              onClick={() => {
                                void handleDownload(backup.fileName);
                              }}
                              disabled={downloadingFileName === backup.fileName}
                            >
                              {downloadingFileName === backup.fileName
                                ? "Downloading..."
                                : "Download"}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <DataListCards className="md:hidden">
                  {backups.map((backup) => (
                    <DataListCard
                      key={backup.fileName}
                      title={backup.fileName}
                      actions={
                        <Button
                          variant="outline"
                          className="w-full"
                          onClick={() => {
                            void handleDownload(backup.fileName);
                          }}
                          disabled={downloadingFileName === backup.fileName}
                        >
                          {downloadingFileName === backup.fileName
                            ? "Downloading..."
                            : "Download"}
                        </Button>
                      }
                    >
                      <DataListCardField
                        label="Created"
                        value={formatBackupDate(backup.createdAt)}
                      />
                      <DataListCardField
                        label="Size"
                        value={formatBackupFileSize(backup.fileSize)}
                      />
                    </DataListCard>
                  ))}
                </DataListCards>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
