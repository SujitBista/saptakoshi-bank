import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { isIP } from "node:net";
import os from "node:os";
import path from "node:path";
import { Client, type FileEntryWithStats, type SFTPWrapper, type Stats } from "ssh2";
import { isUploadBackupFileName, type UploadBackupSummary } from "./upload-backup";

const SFTP_NO_SUCH_FILE = 2;
const SFTP_PERMISSION_DENIED = 3;

export interface RemoteBackupConnection {
  host: string;
  port: number;
  username: string;
  password: string;
  remotePath: string;
  expectedFingerprint?: string | null;
}

export interface RemoteBackupInput {
  host: string;
  port?: unknown;
  remotePath: string;
  username: string;
  password: string;
}

export function formatRemoteBackupLocation(host: string, remotePath: string): string {
  const shownHost = host.includes(":") ? `[${host}]` : host;
  return `${shownHost}:${remotePath}`;
}

export function parseBackupServerHost(raw: string): string {
  const host = raw.trim();
  if (isIP(host) === 0) {
    throw new Error("Enter the destination server IP address.");
  }
  return host;
}

export function parseBackupServerPort(raw: unknown): number {
  if (raw === undefined || raw === null || raw === "") {
    return 22;
  }
  const port = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Enter a port from 1 to 65535.");
  }
  return port;
}

export function parseBackupUsername(raw: string): string {
  const username = raw.trim();
  if (!username || username.length > 128 || /[\u0000-\u001F]/.test(username)) {
    throw new Error("Enter the account name for the destination server.");
  }
  return username;
}

export function normalizeRemoteDirectory(rawPath: string): string {
  const trimmed = rawPath.trim().replace(/\\/g, "/");
  if (!trimmed || /[\u0000-\u001F]/.test(trimmed)) {
    throw new Error("Enter the full folder path on the destination server.");
  }

  const drive = /^[A-Za-z]:\//.test(trimmed);
  if (!trimmed.startsWith("/") && !drive) {
    throw new Error(
      "Enter a full folder path on the destination server, such as /backups/saptakoshi."
    );
  }

  const prefix = drive ? trimmed.slice(0, 2) : "";
  const rest = drive ? trimmed.slice(2) : trimmed;
  const segments = rest.split("/").filter((segment) => segment.length > 0);
  if (segments.some((segment) => segment === "." || segment === "..")) {
    throw new Error("The destination path cannot contain '..'.");
  }
  if (segments.length === 0) {
    return drive ? `${prefix}/` : "/";
  }
  return `${prefix}/${segments.join("/")}`;
}

export function remoteBackupFilePath(directory: string, fileName: string): string {
  if (!isUploadBackupFileName(fileName)) {
    throw new Error("Backup file was not found.");
  }
  return joinRemotePath(directory, fileName);
}

export async function verifyRemoteBackupDestination(
  input: RemoteBackupInput
): Promise<{ remotePath: string; hostFingerprint: string }> {
  const connection = connectionFromInput(input);
  const verified = await connectRemoteBackup(connection, async (sftp) => {
    await assertRemoteDirectory(sftp, connection.remotePath);
    await assertRemoteDirectoryWritable(sftp, connection.remotePath);
  });
  return {
    remotePath: connection.remotePath,
    hostFingerprint: verified.hostFingerprint,
  };
}

export async function uploadRemoteBackup(
  connection: RemoteBackupConnection,
  localZipPath: string
): Promise<void> {
  const remoteFile = remoteBackupFilePath(connection.remotePath, path.basename(localZipPath));
  await connectRemoteBackup(connection, async (sftp) => {
    await fastPut(sftp, localZipPath, remoteFile);
  });
}

export async function listRemoteBackups(
  connection: RemoteBackupConnection
): Promise<UploadBackupSummary[]> {
  const listed = await connectRemoteBackup(connection, async (sftp) => {
    let entries;
    try {
      entries = await readRemoteDirectory(sftp, connection.remotePath);
    } catch (error) {
      if (isSftpCode(error, SFTP_NO_SUCH_FILE)) {
        throw new Error(`Backup folder was not found on the server: ${connection.remotePath}`);
      }
      throw error;
    }

    return entries
      .filter((entry) => isUploadBackupFileName(entry.filename) && !entry.attrs.isDirectory())
      .map((entry) => ({
        fileName: entry.filename,
        fileSize: entry.attrs.size,
        createdAt: new Date(entry.attrs.mtime * 1000).toISOString(),
      }));
  });

  listed.result.sort((left, right) => {
    const byTime = right.createdAt.localeCompare(left.createdAt);
    if (byTime !== 0) {
      return byTime;
    }
    return right.fileName.localeCompare(left.fileName);
  });
  return listed.result;
}

export async function downloadRemoteBackup(
  connection: RemoteBackupConnection,
  fileName: string,
  localPath: string
): Promise<void> {
  const remoteFile = remoteBackupFilePath(connection.remotePath, fileName);
  await connectRemoteBackup(connection, async (sftp) => {
    try {
      await fastGet(sftp, remoteFile, localPath);
    } catch (error) {
      if (isSftpCode(error, SFTP_NO_SUCH_FILE)) {
        throw new Error("Backup file was not found.");
      }
      throw error;
    }
  });
}

function connectionFromInput(input: RemoteBackupInput): RemoteBackupConnection {
  return {
    host: parseBackupServerHost(input.host),
    port: parseBackupServerPort(input.port),
    username: parseBackupUsername(input.username),
    password: input.password,
    remotePath: normalizeRemoteDirectory(input.remotePath),
  };
}

async function assertRemoteDirectory(sftp: SFTPWrapper, remotePath: string): Promise<void> {
  let stats: Stats;
  try {
    stats = await statRemotePath(sftp, remotePath);
  } catch (error) {
    if (isSftpCode(error, SFTP_NO_SUCH_FILE)) {
      throw new Error(`Backup folder was not found on the server: ${remotePath}`);
    }
    throw error;
  }
  if (!stats.isDirectory()) {
    throw new Error(`Backup path is not a folder on the server: ${remotePath}`);
  }
}

async function assertRemoteDirectoryWritable(sftp: SFTPWrapper, remotePath: string): Promise<void> {
  const probeRemote = joinRemotePath(remotePath, `.saptakoshi-write-check-${randomUUID()}`);
  const probeLocal = path.join(os.tmpdir(), `saptakoshi-write-check-${randomUUID()}`);
  await fs.writeFile(probeLocal, "ok\n");
  try {
    await fastPut(sftp, probeLocal, probeRemote);
    await unlinkRemote(sftp, probeRemote).catch(() => undefined);
  } catch (error) {
    if (isSftpCode(error, SFTP_PERMISSION_DENIED)) {
      throw new Error("The backup server account cannot write to that folder.");
    }
    throw error;
  } finally {
    await fs.rm(probeLocal, { force: true });
  }
}

function joinRemotePath(directory: string, name: string): string {
  if (!name || name.includes("/") || name.includes("\\") || name === "." || name === "..") {
    throw new Error("Backup file was not found.");
  }
  return directory === "/" ? `/${name}` : `${directory}/${name}`;
}

function connectRemoteBackup<T>(
  connection: RemoteBackupConnection,
  action: (sftp: SFTPWrapper) => Promise<T>
): Promise<{ result: T; hostFingerprint: string }> {
  return new Promise((resolve, reject) => {
    const client = new Client();
    let settled = false;
    let fingerprint = "";
    let rejectedKey = false;

    const finish = (error?: unknown, result?: T) => {
      if (settled) {
        return;
      }
      settled = true;
      client.end();
      if (error) {
        reject(mapRemoteError(error, connection, rejectedKey));
        return;
      }
      resolve({ result: result as T, hostFingerprint: fingerprint });
    };

    client.on("ready", () => {
      client.sftp((error, sftp) => {
        if (error || !sftp) {
          finish(error ?? new Error("Unable to open a file session on the backup server."));
          return;
        }
        action(sftp).then(
          (result) => finish(undefined, result),
          (actionError) => finish(actionError)
        );
      });
    });
    client.on("error", (error) => finish(error));

    try {
      client.connect({
        host: connection.host,
        port: connection.port,
        username: connection.username,
        password: connection.password,
        readyTimeout: 20_000,
        tryKeyboard: false,
        hostVerifier: (key: Buffer) => {
          fingerprint = createHash("sha256").update(key).digest("hex");
          if (connection.expectedFingerprint && connection.expectedFingerprint !== fingerprint) {
            rejectedKey = true;
            return false;
          }
          return true;
        },
      });
    } catch (error) {
      finish(error);
    }
  });
}

function fastPut(sftp: SFTPWrapper, localPath: string, remotePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    sftp.fastPut(localPath, remotePath, (error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

function fastGet(sftp: SFTPWrapper, remotePath: string, localPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    sftp.fastGet(remotePath, localPath, (error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

function statRemotePath(sftp: SFTPWrapper, remotePath: string): Promise<Stats> {
  return new Promise((resolve, reject) => {
    sftp.stat(remotePath, (error, stats) => {
      if (error || !stats) {
        reject(error ?? new Error(`Backup folder was not found on the server: ${remotePath}`));
        return;
      }
      resolve(stats);
    });
  });
}

function readRemoteDirectory(
  sftp: SFTPWrapper,
  remotePath: string
): Promise<FileEntryWithStats[]> {
  return new Promise((resolve, reject) => {
    sftp.readdir(remotePath, (error, list) => {
      if (error || !list) {
        reject(error ?? new Error(`Backup folder was not found on the server: ${remotePath}`));
        return;
      }
      resolve(list);
    });
  });
}

function unlinkRemote(sftp: SFTPWrapper, remotePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    sftp.unlink(remotePath, (error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

function mapRemoteError(
  error: unknown,
  connection: RemoteBackupConnection,
  rejectedKey: boolean
): Error {
  if (rejectedKey) {
    return new Error(
      "The backup server key changed. Save the server again to accept the new key."
    );
  }
  if (error instanceof Error) {
    if (
      error.message.startsWith("Backup") ||
      error.message.startsWith("The backup") ||
      error.message.startsWith("Enter ") ||
      error.message.startsWith("Unable to") ||
      error.message.startsWith("Saved backup")
    ) {
      return error;
    }
    if (/authentication methods failed|authentication failed/i.test(error.message)) {
      return new Error("The backup server rejected the username or password.");
    }
    const code = "code" in error ? String(error.code) : "";
    if (
      /timed out|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|ENOTFOUND/i.test(error.message) ||
      /ECONN|ETIMEDOUT|ENOTFOUND|EHOSTUNREACH|ENETUNREACH/.test(code)
    ) {
      return new Error(
        `Unable to connect to the backup server at ${connection.host}:${connection.port}.`
      );
    }
    if (error.message) {
      return error;
    }
  }
  return new Error("Unable to reach the backup server.");
}

function isSftpCode(error: unknown, code: number): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === code);
}
