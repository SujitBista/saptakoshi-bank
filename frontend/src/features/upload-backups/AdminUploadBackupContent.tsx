"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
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
  createUploadBackup,
  downloadUploadBackup,
  fetchUploadBackups,
  formatBackupDate,
  formatBackupFileSize,
} from "@/features/upload-backups/api";
import type { UploadBackup } from "@/features/upload-backups/types";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { getApiErrorMessage } from "@/lib/api-client";

export function AdminUploadBackupContent() {
  const { user, isReady, handleLogout } = useAdminAuth();
  const [hasMounted, setHasMounted] = useState(false);
  const [backups, setBackups] = useState<UploadBackup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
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
      setBackups(response.backups);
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

  async function handleCreateBackup() {
    setIsCreating(true);
    setError(null);
    setSuccess(null);

    try {
      const backup = await createUploadBackup();
      setSuccess(
        `Backup created: ${backup.fileName}. ${backup.fileCount} file(s) archived.`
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
              Save a ZIP of the uploaded files on the server, then download a copy.
              Creating a backup leaves the original files unchanged.
            </p>
          </div>
          <Button
            className="w-full sm:w-auto"
            onClick={() => {
              void handleCreateBackup();
            }}
            disabled={isCreating}
          >
            {isCreating ? "Creating backup..." : "Create backup"}
          </Button>
        </div>

        {success ? (
          <div
            className="mb-6 rounded-lg border border-brand-green-15 bg-brand-green-05 px-4 py-3 text-sm text-brand-black"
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
                : `${backups.length} backup${backups.length === 1 ? "" : "s"} on the server`
            }
          />
          <CardContent>
            {error ? (
              <div
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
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
                  Create a backup to save the uploaded files.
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
