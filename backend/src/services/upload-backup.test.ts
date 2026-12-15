import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { backupUploads, listUploadBackups, resolveUploadBackupFile } from "./upload-backup";

const execFileAsync = promisify(execFile);

const originalUploadDir = process.env.UPLOAD_DIR;
const originalBackupDir = process.env.BACKUP_DIR;
const tempRoots: string[] = [];

afterEach(async () => {
  restoreEnv("UPLOAD_DIR", originalUploadDir);
  restoreEnv("BACKUP_DIR", originalBackupDir);
  await Promise.all(tempRoots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe("backupUploads", () => {
  it("archives a regular file, a hidden file, and a nested folder", async () => {
    const { uploadDir, backupDir } = await createTempDirs();
    await writeSampleUploads(uploadDir);
    const before = await snapshotFiles(uploadDir);
    const now = new Date(2026, 11, 14, 14, 30, 0);

    const result = await backupUploads({ uploadDir, backupDir, now });

    const realBackupDir = await fs.realpath(backupDir);
    const realUploadDir = await fs.realpath(uploadDir);
    expect(path.basename(result.zipPath)).toBe("uploads-2026-12-14_14-30-00.zip");
    expect(result.fileCount).toBe(4);
    expect(result.zipPath.startsWith(`${realBackupDir}${path.sep}`)).toBe(true);
    expect(isInside(realUploadDir, result.zipPath)).toBe(false);

    const extractDir = path.join(path.dirname(uploadDir), "extracted");
    await fs.mkdir(extractDir);
    await execFileAsync("unzip", ["-q", result.zipPath, "-d", extractDir]);

    expect(await readTree(extractDir)).toEqual(await readTree(uploadDir));
    expect(await snapshotFiles(uploadDir)).toEqual(before);
  });

  it("uses UPLOAD_DIR and BACKUP_DIR when no paths are passed", async () => {
    const { uploadDir, backupDir } = await createTempDirs();
    await writeSampleUploads(uploadDir);
    process.env.UPLOAD_DIR = uploadDir;
    process.env.BACKUP_DIR = backupDir;

    const result = await backupUploads({ now: new Date(2026, 11, 14, 9, 5, 7) });

    expect(result.zipPath).toBe(
      path.join(await fs.realpath(backupDir), "uploads-2026-12-14_09-05-07.zip")
    );
    expect(await fs.readFile(path.join(uploadDir, "notice.txt"), "utf8")).toBe("Sample branch notice\n");
  });

  it("keeps both backups when two runs share the same second", async () => {
    const { uploadDir, backupDir } = await createTempDirs();
    await writeSampleUploads(uploadDir);
    const now = new Date(2026, 11, 14, 14, 30, 0);

    const first = await backupUploads({ uploadDir, backupDir, now });
    const second = await backupUploads({ uploadDir, backupDir, now });

    expect(path.basename(first.zipPath)).toBe("uploads-2026-12-14_14-30-00.zip");
    expect(path.basename(second.zipPath)).toBe("uploads-2026-12-14_14-30-00-2.zip");
    await execFileAsync("unzip", ["-tqq", first.zipPath]);
    await execFileAsync("unzip", ["-tqq", second.zipPath]);
    const uploaded = await readTree(uploadDir);
    expect(uploaded.get("notice.txt")).toBe("Sample branch notice\n");
    expect(uploaded.get(".hidden")).toBe("hidden upload marker\n");
    expect(uploaded.get("branches/kathmandu/form.txt")).toBe("Sample account form\n");
  });

  it("removes the incomplete zip and leaves uploaded files in place when verification fails", async () => {
    const { uploadDir, backupDir } = await createTempDirs();
    await writeSampleUploads(uploadDir);
    await fs.writeFile(path.join(backupDir, "older-backup.zip"), "keep");
    const blockedFile = path.join(uploadDir, "notice.txt");
    await fs.chmod(blockedFile, 0o000);

    try {
      await expect(
        backupUploads({
          uploadDir,
          backupDir,
          now: new Date(2026, 11, 14, 14, 30, 1),
        })
      ).rejects.toThrow('Unable to read "notice.txt" from the upload directory');

      await expect(fs.access(path.join(backupDir, "uploads-2026-12-14_14-30-01.zip"))).rejects.toThrow();
      expect(await fs.readFile(path.join(backupDir, "older-backup.zip"), "utf8")).toBe("keep");
      expect(await fs.readFile(path.join(uploadDir, ".hidden"), "utf8")).toBe("hidden upload marker\n");
      expect(await fs.readFile(path.join(uploadDir, "branches", "kathmandu", "form.txt"), "utf8")).toBe(
        "Sample account form\n"
      );
    } finally {
      await fs.chmod(blockedFile, 0o644);
    }

    expect(await fs.readFile(blockedFile, "utf8")).toBe("Sample branch notice\n");
  });

  it("rejects a backup directory inside the upload directory before writing a zip", async () => {
    const { uploadDir } = await createTempDirs();
    await writeSampleUploads(uploadDir);
    const backupDir = path.join(uploadDir, "backups");

    await expect(backupUploads({ uploadDir, backupDir })).rejects.toThrow(
      /Backup directory must be outside the upload directory/
    );
    expect(await fs.readdir(uploadDir)).not.toContain("backups");
  });

  it("lists backup zips and resolves a download path inside the backup directory", async () => {
    const { uploadDir, backupDir } = await createTempDirs();
    await writeSampleUploads(uploadDir);
    process.env.UPLOAD_DIR = uploadDir;
    process.env.BACKUP_DIR = backupDir;
    await fs.writeFile(path.join(backupDir, "notes.txt"), "not a backup");
    await fs.symlink(
      path.join(uploadDir, "notice.txt"),
      path.join(backupDir, "uploads-2026-12-14_14-30-09.zip")
    );

    const created = await backupUploads({ now: new Date(2026, 11, 14, 14, 30, 0) });
    const backups = await listUploadBackups();

    expect(backups.map((backup) => backup.fileName)).toEqual(["uploads-2026-12-14_14-30-00.zip"]);
    expect(backups[0]?.fileSize).toBeGreaterThan(0);
    const resolved = await resolveUploadBackupFile("uploads-2026-12-14_14-30-00.zip");
    expect(resolved.absolutePath).toBe(created.zipPath);
    await expect(resolveUploadBackupFile("../notice.txt")).rejects.toThrow("Backup file was not found.");
    await expect(resolveUploadBackupFile("notes.txt")).rejects.toThrow("Backup file was not found.");
    await expect(resolveUploadBackupFile("uploads-2026-12-14_14-30-09.zip")).rejects.toThrow(
      "Backup file was not found."
    );
  });
});

async function createTempDirs(): Promise<{ root: string; uploadDir: string; backupDir: string }> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "upload-backup-"));
  tempRoots.push(root);
  const uploadDir = path.join(root, "uploads");
  const backupDir = path.join(root, "backups");
  await fs.mkdir(uploadDir);
  await fs.mkdir(backupDir);
  return { root, uploadDir, backupDir };
}

async function writeSampleUploads(uploadDir: string): Promise<void> {
  await fs.mkdir(path.join(uploadDir, "branches", "kathmandu", "pending"), { recursive: true });
  await fs.writeFile(path.join(uploadDir, "notice.txt"), "Sample branch notice\n");
  await fs.writeFile(path.join(uploadDir, ".hidden"), "hidden upload marker\n");
  await fs.writeFile(path.join(uploadDir, "branches", "kathmandu", "form.txt"), "Sample account form\n");
  await fs.writeFile(path.join(uploadDir, "branches", "kathmandu", ".marker"), "nested hidden file\n");
}

async function readTree(root: string): Promise<Map<string, string>> {
  const files = new Map<string, string>();

  async function walk(current: string): Promise<void> {
    const entries = await fs.readdir(current, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      const absolute = path.join(current, entry.name);
      const relative = path.relative(root, absolute).split(path.sep).join("/");
      if (entry.isDirectory()) {
        const children = await fs.readdir(absolute);
        if (children.length === 0) {
          files.set(`${relative}/`, "");
        }
        await walk(absolute);
        continue;
      }
      if (entry.isFile()) {
        files.set(relative, await fs.readFile(absolute, "utf8"));
      }
    }
  }

  await walk(root);
  return files;
}

async function snapshotFiles(
  root: string
): Promise<Array<{ path: string; content: string; mtimeMs: number }>> {
  const snapshots: Array<{ path: string; content: string; mtimeMs: number }> = [];

  async function walk(current: string): Promise<void> {
    const entries = await fs.readdir(current, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      const absolute = path.join(current, entry.name);
      const relative = path.relative(root, absolute).split(path.sep).join("/");
      const stats = await fs.stat(absolute);
      if (entry.isDirectory()) {
        await walk(absolute);
        continue;
      }
      if (entry.isFile()) {
        snapshots.push({
          path: relative,
          content: await fs.readFile(absolute, "utf8"),
          mtimeMs: stats.mtimeMs,
        });
      }
    }
  }

  await walk(root);
  return snapshots;
}

function isInside(parent: string, candidate: string): boolean {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function restoreEnv(name: "UPLOAD_DIR" | "BACKUP_DIR", value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
}
