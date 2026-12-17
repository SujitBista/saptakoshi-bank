import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findBackupSettings, saveBackupSettings } from "../repositories/backup-settings.repository";
import { getSavedBackupDestination, setBackupDestination } from "./backup-destination";

vi.mock("../repositories/backup-settings.repository", () => ({
  findBackupSettings: vi.fn(),
  saveBackupSettings: vi.fn(),
}));

const originalUploadDir = process.env.UPLOAD_DIR;
const tempRoots: string[] = [];

afterEach(async () => {
  if (originalUploadDir === undefined) {
    delete process.env.UPLOAD_DIR;
  } else {
    process.env.UPLOAD_DIR = originalUploadDir;
  }
  vi.clearAllMocks();
  await Promise.all(tempRoots.splice(0).map((root) => fs.rm(root, { recursive: true, force: true })));
});

describe("setBackupDestination", () => {
  it("stores the real path of an existing folder", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "backup-destination-"));
    tempRoots.push(root);
    const uploadDir = path.join(root, "uploads");
    const diskDir = path.join(root, "hard-disk");
    await fs.mkdir(uploadDir);
    await fs.mkdir(diskDir);
    process.env.UPLOAD_DIR = uploadDir;
    vi.mocked(saveBackupSettings).mockResolvedValue();

    const saved = await setBackupDestination({
      kind: "local",
      destinationPath: `${diskDir}/`,
    });

    const destinationPath = await fs.realpath(diskDir);
    expect(saved).toEqual({ kind: "local", destinationPath });
    expect(saveBackupSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        destinationKind: "local",
        destinationPath,
      })
    );
  });

  it("does not store a folder that is missing", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "backup-destination-"));
    tempRoots.push(root);
    const uploadDir = path.join(root, "uploads");
    await fs.mkdir(uploadDir);
    process.env.UPLOAD_DIR = uploadDir;

    await expect(
      setBackupDestination({
        kind: "local",
        destinationPath: path.join(root, "missing"),
      })
    ).rejects.toThrow(/Backup folder was not found/);
    expect(saveBackupSettings).not.toHaveBeenCalled();
  });

  it("rejects a destination server that is not an IP address", async () => {
    await expect(
      setBackupDestination({
        kind: "remote",
        host: "backup.example",
        remotePath: "/backups/saptakoshi",
        username: "backup",
        password: "secret",
      })
    ).rejects.toThrow(/IP address/);
    expect(saveBackupSettings).not.toHaveBeenCalled();
  });
});

describe("getSavedBackupDestination", () => {
  it("returns the saved folder", async () => {
    vi.mocked(findBackupSettings).mockResolvedValue({
      destination_kind: "local",
      destination_path: "/Volumes/Backup/saptakoshi",
      host: null,
      port: null,
      remote_path: null,
      username: null,
      password_ciphertext: null,
      host_fingerprint: null,
    });

    await expect(getSavedBackupDestination()).resolves.toEqual({
      kind: "local",
      destinationPath: "/Volumes/Backup/saptakoshi",
    });
  });
});
