import { createHash } from "node:crypto";
import { constants as fsConstants, createReadStream, createWriteStream, type ReadStream } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Zip, ZipDeflate, ZipPassThrough } from "fflate";
import * as yauzl from "yauzl";
import type { Entry, ZipFile } from "yauzl";
import { getUploadDir } from "../config/upload-dir";

const DEFAULT_BACKUP_DIR = path.join(process.cwd(), "backups");
const MAX_SAME_SECOND_BACKUPS = 1000;
const BACKUP_FILE_NAME_PATTERN =
  /^uploads-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:-\d+)?\.zip$/;
const BACKUP_NOT_FOUND_MESSAGE = "Backup file was not found.";

export interface BackupUploadsOptions {
  uploadDir?: string;
  backupDir?: string;
  now?: Date;
  requireExistingBackupDir?: boolean;
}

export interface BackupUploadsResult {
  zipPath: string;
  fileCount: number;
}

export interface UploadBackupSummary {
  fileName: string;
  fileSize: number;
  createdAt: string;
}

interface ArchiveFile {
  zipName: string;
  absolutePath: string;
}

interface ArchiveTree {
  directories: string[];
  files: ArchiveFile[];
}

export async function backupUploads(
  options: BackupUploadsOptions = {}
): Promise<BackupUploadsResult> {
  const uploadDir = await resolveUploadDirectory(options.uploadDir);
  const backupDir = await resolveBackupDirectory(
    uploadDir,
    options.backupDir,
    options.requireExistingBackupDir === true
  );
  const tree = await collectArchiveTree(uploadDir);
  const zipPath = await allocateZipPath(backupDir, options.now ?? new Date());

  try {
    const expectedHashes = await writeZipArchive(zipPath, tree);
    await verifyZipArchive(zipPath, expectedHashes, new Set(tree.directories));
    return {
      zipPath,
      fileCount: tree.files.length,
    };
  } catch (error) {
    await fs.rm(zipPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

function getBackupDir(): string {
  return path.resolve(process.env.BACKUP_DIR?.trim() || DEFAULT_BACKUP_DIR);
}

export function isUploadBackupFileName(fileName: string): boolean {
  return BACKUP_FILE_NAME_PATTERN.test(fileName);
}

export async function listUploadBackups(
  backupDirOverride?: string
): Promise<UploadBackupSummary[]> {
  const backupDir = await readBackupDirectory(backupDirOverride);
  if (!backupDir) {
    return [];
  }

  const entries = await fs.readdir(backupDir, { withFileTypes: true });
  const backups: UploadBackupSummary[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !isUploadBackupFileName(entry.name)) {
      continue;
    }

    const absolutePath = path.join(backupDir, entry.name);
    const realPath = await fs.realpath(absolutePath);
    if (realPath === backupDir || !isSameOrInside(backupDir, realPath)) {
      continue;
    }

    const stats = await fs.stat(realPath);
    if (!stats.isFile()) {
      continue;
    }

    backups.push({
      fileName: entry.name,
      fileSize: stats.size,
      createdAt: stats.mtime.toISOString(),
    });
  }

  backups.sort((left, right) => {
    const byTime = right.createdAt.localeCompare(left.createdAt);
    if (byTime !== 0) {
      return byTime;
    }
    return right.fileName.localeCompare(left.fileName);
  });

  return backups;
}

export async function resolveUploadBackupFile(
  fileName: string,
  backupDirOverride?: string
): Promise<{ absolutePath: string; fileName: string }> {
  if (!isUploadBackupFileName(fileName)) {
    throw new Error(BACKUP_NOT_FOUND_MESSAGE);
  }

  const backupDir = await readBackupDirectory(backupDirOverride);
  if (!backupDir) {
    throw new Error(BACKUP_NOT_FOUND_MESSAGE);
  }

  const absolutePath = path.resolve(backupDir, fileName);
  if (absolutePath === backupDir || !isSameOrInside(backupDir, absolutePath)) {
    throw new Error(BACKUP_NOT_FOUND_MESSAGE);
  }

  let stats;
  try {
    stats = await fs.lstat(absolutePath);
  } catch (error) {
    if (isErrno(error, "ENOENT")) {
      throw new Error(BACKUP_NOT_FOUND_MESSAGE);
    }
    throw new Error(`Unable to read backup file: ${errorMessage(error)}`);
  }

  if (!stats.isFile()) {
    throw new Error(BACKUP_NOT_FOUND_MESSAGE);
  }

  return { absolutePath, fileName };
}

async function readBackupDirectory(override?: string): Promise<string | null> {
  const trimmedOverride = override?.trim() ?? "";
  const required = trimmedOverride.length > 0;
  const configured = required ? path.resolve(trimmedOverride) : getBackupDir();
  let stats;

  try {
    stats = await fs.stat(configured);
  } catch (error) {
    if (isErrno(error, "ENOENT")) {
      if (required) {
        throw new Error(`Backup folder was not found: ${configured}`);
      }
      return null;
    }
    throw new Error(`Unable to read backup directory: ${errorMessage(error)}`);
  }

  if (!stats.isDirectory()) {
    throw new Error(
      required
        ? `Backup path is not a folder: ${configured}`
        : `Backup path is not a directory: ${configured}`
    );
  }

  return fs.realpath(configured);
}

export async function resolveExistingBackupDirectory(
  rawPath: string,
  uploadDirOverride?: string
): Promise<string> {
  const expanded = expandBackupPath(rawPath);
  if (!expanded || expanded.includes("\0")) {
    throw new Error("Enter the full folder path on the hard disk.");
  }
  if (!path.isAbsolute(expanded)) {
    throw new Error("Enter a full path to a folder that already exists on the hard disk.");
  }

  const uploadDir = await resolveUploadDirectory(uploadDirOverride);
  return resolveBackupDirectory(uploadDir, expanded, true);
}

function expandBackupPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (trimmed === "~") {
    return os.homedir();
  }
  if (trimmed.startsWith("~/") || trimmed.startsWith(`~${path.sep}`)) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return trimmed;
}

async function resolveUploadDirectory(override?: string): Promise<string> {
  const resolved = override?.trim() ? path.resolve(override) : getUploadDir();

  let stats;
  try {
    stats = await fs.stat(resolved);
  } catch (error) {
    if (isErrno(error, "ENOENT")) {
      throw new Error(`Upload directory does not exist: ${resolved}`);
    }
    throw new Error(`Unable to read upload directory ${resolved}: ${errorMessage(error)}`);
  }

  if (!stats.isDirectory()) {
    throw new Error(`Upload path is not a directory: ${resolved}`);
  }

  return fs.realpath(resolved);
}

async function resolveBackupDirectory(
  uploadDir: string,
  override?: string,
  requireExisting = false
): Promise<string> {
  const resolved = override?.trim() ? path.resolve(override) : getBackupDir();

  if (requireExisting) {
    let stats;
    try {
      stats = await fs.stat(resolved);
    } catch (error) {
      if (isErrno(error, "ENOENT")) {
        throw new Error(`Backup folder was not found: ${resolved}`);
      }
      throw new Error(`Unable to read backup folder: ${errorMessage(error)}`);
    }

    if (!stats.isDirectory()) {
      throw new Error(`Backup path is not a folder: ${resolved}`);
    }

    const realBackupDir = await fs.realpath(resolved);
    assertBackupDirOutsideUploads(uploadDir, realBackupDir);
    await assertBackupDirectoryWritable(realBackupDir);
    return realBackupDir;
  }

  assertBackupDirOutsideUploads(uploadDir, await prospectiveRealPath(resolved));
  await fs.mkdir(resolved, { recursive: true });
  const realBackupDir = await fs.realpath(resolved);
  assertBackupDirOutsideUploads(uploadDir, realBackupDir);

  const stats = await fs.stat(realBackupDir);
  if (!stats.isDirectory()) {
    throw new Error(`Backup path is not a directory: ${realBackupDir}`);
  }

  return realBackupDir;
}

async function assertBackupDirectoryWritable(backupDir: string): Promise<void> {
  try {
    await fs.access(backupDir, fsConstants.W_OK);
  } catch {
    throw new Error(`Unable to write to the backup folder: ${backupDir}`);
  }
}

async function prospectiveRealPath(target: string): Promise<string> {
  const missing: string[] = [];
  let current = path.resolve(target);

  while (true) {
    try {
      const existing = await fs.realpath(current);
      return missing.length === 0 ? existing : path.join(existing, ...missing);
    } catch (error) {
      if (!isErrno(error, "ENOENT")) {
        throw new Error(`Unable to prepare backup directory ${target}: ${errorMessage(error)}`);
      }

      const parent = path.dirname(current);
      if (parent === current) {
        throw new Error(`Unable to prepare backup directory ${target}: ${errorMessage(error)}`);
      }

      missing.unshift(path.basename(current));
      current = parent;
    }
  }
}

function assertBackupDirOutsideUploads(uploadDir: string, backupDir: string): void {
  if (isSameOrInside(uploadDir, backupDir)) {
    throw new Error(
      `Backup directory must be outside the upload directory (${backupDir} is inside ${uploadDir}).`
    );
  }
}

function isSameOrInside(parent: string, candidate: string): boolean {
  const relative = path.relative(parent, candidate);
  return (
    relative === "" ||
    (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
  );
}

async function collectArchiveTree(root: string): Promise<ArchiveTree> {
  const directories: string[] = [];
  const files: ArchiveFile[] = [];

  async function walk(current: string): Promise<void> {
    const entries = await fs.readdir(current, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      const absolutePath = path.join(current, entry.name);
      const zipName = toZipName(root, absolutePath);

      if (entry.isSymbolicLink()) {
        throw new Error(
          `Cannot back up symbolic link "${zipName}" in the upload directory. Replace it with a regular file or folder.`
        );
      }

      if (entry.isDirectory()) {
        directories.push(zipName);
        await walk(absolutePath);
        continue;
      }

      if (entry.isFile()) {
        files.push({ zipName, absolutePath });
      }
    }
  }

  await walk(root);
  return { directories, files };
}

function toZipName(root: string, absolutePath: string): string {
  const relative = path.relative(root, absolutePath);
  const zipName = relative.split(path.sep).join("/");
  const segments = zipName.split("/");

  if (
    !zipName ||
    zipName.startsWith("/") ||
    path.isAbsolute(relative) ||
    segments.some((segment) => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error(`Refusing to archive a path outside the upload directory: ${absolutePath}`);
  }

  return zipName;
}

function formatBackupTimestamp(date: Date): string {
  const pad = (value: number, length = 2) => String(value).padStart(length, "0");
  const day = `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  return `${day}_${time}`;
}

async function allocateZipPath(backupDir: string, now: Date): Promise<string> {
  const stamp = formatBackupTimestamp(now);

  for (let attempt = 1; attempt <= MAX_SAME_SECOND_BACKUPS; attempt += 1) {
    const suffix = attempt === 1 ? "" : `-${attempt}`;
    const zipPath = path.join(backupDir, `uploads-${stamp}${suffix}.zip`);

    try {
      const handle = await fs.open(zipPath, "wx");
      await handle.close();
      return zipPath;
    } catch (error) {
      if (isErrno(error, "EEXIST")) {
        continue;
      }
      throw new Error(`Unable to create backup file ${zipPath}: ${errorMessage(error)}`);
    }
  }

  throw new Error(`Unable to create a unique backup name for ${stamp}.`);
}

async function writeZipArchive(
  zipPath: string,
  tree: ArchiveTree
): Promise<Map<string, string>> {
  const expectedHashes = new Map<string, string>();

  await new Promise<void>((resolve, reject) => {
    const output = createWriteStream(zipPath);
    const zip = new Zip();
    let settled = false;
    let activeReader: ReadStream | null = null;

    const fail = (error: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      activeReader?.destroy();
      try {
        zip.terminate();
      } catch {
        // The incomplete archive is discarded by the caller.
      }
      output.destroy();
      reject(error instanceof Error ? error : new Error("Failed to create backup zip"));
    };

    output.on("error", fail);
    zip.ondata = (error, chunk, final) => {
      if (settled) {
        return;
      }
      if (error) {
        fail(error);
        return;
      }

      try {
        output.write(Buffer.from(chunk));
        if (final) {
          output.end(() => {
            if (!settled) {
              settled = true;
              resolve();
            }
          });
        }
      } catch (writeError) {
        fail(writeError);
      }
    };

    const appendEntry = (
      entry: ZipPassThrough | ZipDeflate,
      readBody: (
        push: (chunk: Uint8Array, final: boolean) => void,
        rejectEntry: (error: unknown) => void
      ) => void
    ) =>
      new Promise<void>((resolveEntry, rejectEntry) => {
        zip.add(entry);
        const previous = entry.ondata;
        entry.ondata = (error, chunk, final) => {
          try {
            previous(error, chunk, final);
          } catch (handlerError) {
            rejectEntry(handlerError);
            return;
          }

          if (settled || error) {
            rejectEntry(error ?? new Error("Failed to create backup zip"));
            return;
          }

          if (final) {
            resolveEntry();
          }
        };

        try {
          readBody((chunk, final) => entry.push(chunk, final), rejectEntry);
        } catch (error) {
          rejectEntry(error);
        }
      });

    void (async () => {
      try {
        for (const directory of tree.directories) {
          const entry = new ZipPassThrough(`${directory}/`);
          await appendEntry(entry, (push) => {
            push(new Uint8Array(0), true);
          });
        }

        for (const file of tree.files) {
          const hash = createHash("sha256");
          const entry = new ZipDeflate(file.zipName, { level: 6 });
          const reader = createReadStream(file.absolutePath);
          activeReader = reader;

          await appendEntry(entry, (push, rejectEntry) => {
            reader.on("data", (chunk: Buffer | string) => {
              try {
                const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
                hash.update(bytes);
                push(new Uint8Array(bytes), false);
              } catch (error) {
                rejectEntry(error);
              }
            });
            reader.on("error", (error) => {
              rejectEntry(
                new Error(
                  `Unable to read "${file.zipName}" from the upload directory: ${errorMessage(error)}`
                )
              );
            });
            reader.on("end", () => {
              try {
                push(new Uint8Array(0), true);
              } catch (error) {
                rejectEntry(error);
              }
            });
          });

          activeReader = null;
          expectedHashes.set(file.zipName, hash.digest("hex"));
        }

        zip.end();
      } catch (error) {
        fail(error);
      }
    })();
  });

  return expectedHashes;
}

async function verifyZipArchive(
  zipPath: string,
  expectedHashes: Map<string, string>,
  expectedDirectories: Set<string>
): Promise<void> {
  let zipFile: ZipFile;
  try {
    zipFile = await yauzl.openPromise(zipPath, {
      autoClose: false,
      decodeStrings: true,
      lazyEntries: true,
      strictFileNames: true,
      validateEntrySizes: true,
    });
  } catch (error) {
    throw new Error(`Backup zip is not readable: ${errorMessage(error)}`);
  }

  try {
    const actualHashes = new Map<string, string>();
    const actualDirectories = new Set<string>();
    await readZipEntries(zipFile, actualHashes, actualDirectories);
    assertArchiveMatches(expectedHashes, expectedDirectories, actualHashes, actualDirectories);
  } finally {
    zipFile.close();
  }
}

function readZipEntries(
  zipFile: ZipFile,
  actualHashes: Map<string, string>,
  actualDirectories: Set<string>
): Promise<void> {
  return new Promise((resolve, reject) => {
    const fail = (error: unknown) => {
      reject(
        error instanceof Error && error.message.startsWith("Backup zip")
          ? error
          : new Error(`Backup zip failed verification: ${errorMessage(error)}`)
      );
    };

    zipFile.on("error", fail);
    zipFile.on("end", () => resolve());
    zipFile.on("entry", (entry: Entry) => {
      let entryName: string;
      try {
        entryName = validateZipEntryName(entry.fileName);
      } catch (error) {
        fail(error);
        return;
      }

      if (entry.fileName.endsWith("/")) {
        if (actualDirectories.has(entryName)) {
          fail(new Error(`Backup zip contains duplicate folder "${entryName}".`));
          return;
        }
        actualDirectories.add(entryName);
        zipFile.readEntry();
        return;
      }

      zipFile.openReadStream(entry, (error, stream) => {
        if (error || !stream) {
          fail(error ?? new Error(`Unable to read "${entry.fileName}" from the backup zip.`));
          return;
        }

        const hash = createHash("sha256");
        stream.on("error", fail);
        stream.on("data", (chunk: Buffer) => {
          hash.update(chunk);
        });
        stream.on("end", () => {
          if (actualHashes.has(entryName)) {
            fail(new Error(`Backup zip contains duplicate file "${entryName}".`));
            return;
          }
          actualHashes.set(entryName, hash.digest("hex"));
          zipFile.readEntry();
        });
      });
    });
    zipFile.readEntry();
  });
}

function validateZipEntryName(entryName: string): string {
  const normalized = entryName.endsWith("/") ? entryName.slice(0, -1) : entryName;
  const segments = normalized.split("/");

  if (
    !normalized ||
    normalized.startsWith("/") ||
    segments.some((segment) => segment === "" || segment === "." || segment === "..")
  ) {
    throw new Error(`Backup zip contains an unsafe path "${entryName}".`);
  }

  return normalized;
}

function assertArchiveMatches(
  expectedHashes: Map<string, string>,
  expectedDirectories: Set<string>,
  actualHashes: Map<string, string>,
  actualDirectories: Set<string>
): void {
  const expectedFiles = [...expectedHashes.keys()].sort();
  const actualFiles = [...actualHashes.keys()].sort();

  if (expectedFiles.join("\0") !== actualFiles.join("\0")) {
    throw new Error(
      `Backup zip files do not match the upload directory. Expected: ${formatNameList(expectedFiles)}. Found: ${formatNameList(actualFiles)}.`
    );
  }

  for (const name of expectedFiles) {
    if (expectedHashes.get(name) !== actualHashes.get(name)) {
      throw new Error(`Backup zip entry "${name}" does not match the uploaded file.`);
    }
  }

  const expectedDirs = [...expectedDirectories].sort();
  const actualDirs = [...actualDirectories].sort();
  if (expectedDirs.join("\0") !== actualDirs.join("\0")) {
    throw new Error(
      `Backup zip folders do not match the upload directory. Expected: ${formatNameList(expectedDirs)}. Found: ${formatNameList(actualDirs)}.`
    );
  }
}

function formatNameList(names: string[]): string {
  return names.length > 0 ? names.join(", ") : "(none)";
}

function isErrno(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Unknown backup error";
}
