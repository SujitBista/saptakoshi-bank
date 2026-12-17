import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Server, utils, type SFTPWrapper } from "ssh2";
import { afterEach, describe, expect, it, vi } from "vitest";
import { saveBackupSettings } from "../repositories/backup-settings.repository";
import { setBackupDestination } from "./backup-destination";
import { decryptBackupSecret } from "./backup-secret";
import {
  downloadRemoteBackup,
  listRemoteBackups,
  normalizeRemoteDirectory,
  parseBackupServerHost,
  uploadRemoteBackup,
  verifyRemoteBackupDestination,
} from "./remote-backup";

vi.mock("../repositories/backup-settings.repository", () => ({
  findBackupSettings: vi.fn().mockResolvedValue(null),
  saveBackupSettings: vi.fn().mockResolvedValue(undefined),
}));

const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;
const STATUS_OK = utils.sftp.STATUS_CODE.OK;
const STATUS_EOF = utils.sftp.STATUS_CODE.EOF;
const STATUS_NO_SUCH_FILE = utils.sftp.STATUS_CODE.NO_SUCH_FILE;

interface MemoryNode {
  type: "dir" | "file";
  data: Buffer;
  mtime: number;
}

type OpenHandle =
  | { kind: "file"; filePath: string }
  | { kind: "dir"; dirPath: string; sent: boolean };

const servers: Server[] = [];
const originalJwtSecret = process.env.JWT_SECRET;

afterEach(async () => {
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
  vi.clearAllMocks();
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        })
    )
  );
});

describe("remote backup paths", () => {
  it("accepts an IP address and a full folder path", () => {
    expect(parseBackupServerHost("192.168.1.10")).toBe("192.168.1.10");
    expect(normalizeRemoteDirectory("/backups/saptakoshi/")).toBe("/backups/saptakoshi");
    expect(normalizeRemoteDirectory("D:\\Bank\\Backups")).toBe("D:/Bank/Backups");
    expect(() => parseBackupServerHost("backup.local")).toThrow(/IP address/);
    expect(() => normalizeRemoteDirectory("backups")).toThrow(/full folder path/);
    expect(() => normalizeRemoteDirectory("/backups/../secret")).toThrow(/cannot contain/);
  });
});

describe("remote backup transfer", () => {
  it("saves the server after checking the folder, then uploads and downloads a backup", async () => {
    process.env.JWT_SECRET = "test-secret";
    const server = await startMemorySftp({
      username: "backup",
      password: "secret",
      directories: ["/backups/saptakoshi"],
    });

    const saved = await setBackupDestination({
      kind: "remote",
      host: "127.0.0.1",
      port: server.port,
      remotePath: "/backups/saptakoshi",
      username: "backup",
      password: "secret",
    });

    expect(saved).toMatchObject({
      kind: "remote",
      host: "127.0.0.1",
      port: server.port,
      remotePath: "/backups/saptakoshi",
      username: "backup",
      hasPassword: true,
    });
    const stored = vi.mocked(saveBackupSettings).mock.calls[0]?.[0];
    expect(stored?.passwordCiphertext).toBeTruthy();
    expect(decryptBackupSecret(stored?.passwordCiphertext ?? "")).toBe("secret");
    expect(stored?.hostFingerprint).toMatch(/^[a-f0-9]{64}$/);

    const connection = {
      host: "127.0.0.1",
      port: server.port,
      username: "backup",
      password: "secret",
      remotePath: "/backups/saptakoshi",
      expectedFingerprint: stored?.hostFingerprint,
    };
    const fileName = "uploads-2026-12-17_11-30-00.zip";
    const localZip = path.join(os.tmpdir(), fileName);
    await fs.writeFile(localZip, "backup-bytes");
    try {
      await uploadRemoteBackup(connection, localZip);
      const backups = await listRemoteBackups(connection);
      expect(backups.map((backup) => backup.fileName)).toEqual([fileName]);
      expect(backups[0]?.fileSize).toBe(Buffer.byteLength("backup-bytes"));

      const downloaded = path.join(os.tmpdir(), `downloaded-${fileName}`);
      await downloadRemoteBackup(connection, fileName, downloaded);
      expect(await fs.readFile(downloaded, "utf8")).toBe("backup-bytes");
      await fs.rm(downloaded, { force: true });
    } finally {
      await fs.rm(localZip, { force: true });
    }
  });

  it("rejects a wrong password and a missing folder", async () => {
    const server = await startMemorySftp({
      username: "backup",
      password: "secret",
      directories: ["/backups/saptakoshi"],
    });

    await expect(
      verifyRemoteBackupDestination({
        host: "127.0.0.1",
        port: server.port,
        remotePath: "/backups/saptakoshi",
        username: "backup",
        password: "wrong",
      })
    ).rejects.toThrow(/username or password/);

    await expect(
      verifyRemoteBackupDestination({
        host: "127.0.0.1",
        port: server.port,
        remotePath: "/missing",
        username: "backup",
        password: "secret",
      })
    ).rejects.toThrow(/Backup folder was not found/);
  });

  it("rejects the server when its key changes", async () => {
    const first = await startMemorySftp({
      username: "backup",
      password: "secret",
      directories: ["/backups"],
    });
    const verified = await verifyRemoteBackupDestination({
      host: "127.0.0.1",
      port: first.port,
      remotePath: "/backups",
      username: "backup",
      password: "secret",
    });
    await closeServer(first.server);

    const second = await startMemorySftp({
      username: "backup",
      password: "secret",
      directories: ["/backups"],
    });
    await expect(
      uploadRemoteBackup(
        {
          host: "127.0.0.1",
          port: second.port,
          username: "backup",
          password: "secret",
          remotePath: "/backups",
          expectedFingerprint: verified.hostFingerprint,
        },
        await writeSampleZip()
      )
    ).rejects.toThrow(/key changed/);
  });
});

async function writeSampleZip(): Promise<string> {
  const filePath = path.join(os.tmpdir(), "uploads-2026-12-17_11-45-00.zip");
  await fs.writeFile(filePath, "zip");
  return filePath;
}

async function startMemorySftp(options: {
  username: string;
  password: string;
  directories: string[];
}): Promise<{ server: Server; port: number }> {
  const hostKeys = utils.generateKeyPairSync("ed25519");
  const nodes = new Map<string, MemoryNode>();
  nodes.set("/", { type: "dir", data: Buffer.alloc(0), mtime: nowSeconds() });
  for (const directory of options.directories) {
    const normalized = normalizeRemoteDirectory(directory);
    const segments = normalized.split("/").filter((segment) => segment.length > 0);
    let current = "";
    for (const segment of segments) {
      current = `${current}/${segment}`;
      if (!nodes.has(current)) {
        nodes.set(current, { type: "dir", data: Buffer.alloc(0), mtime: nowSeconds() });
      }
    }
  }

  const handles = new Map<number, OpenHandle>();
  let nextHandle = 1;
  const server = new Server({ hostKeys: [hostKeys.private] }, (client) => {
    client.on("error", () => undefined);
    client.on("authentication", (context) => {
      if (
        context.method === "password" &&
        context.username === options.username &&
        context.password === options.password
      ) {
        context.accept();
        return;
      }
      context.reject(["password"]);
    });
    client.on("ready", () => {
      client.on("session", (accept) => {
        const session = accept();
        session.on("sftp", (acceptSftp) => {
          wireSftp(acceptSftp(), nodes, handles, () => nextHandle++);
        });
      });
    });
  });

  server.on("error", () => undefined);
  servers.push(server);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Test SFTP server did not bind a port");
  }
  return { server, port: address.port };
}

function wireSftp(
  sftp: SFTPWrapper,
  nodes: Map<string, MemoryNode>,
  handles: Map<number, OpenHandle>,
  nextHandleId: () => number
): void {
  sftp.on("OPEN", (reqId, filename, flags) => {
    const filePath = normalizeRemoteDirectory(filename);
    const parent = parentPath(filePath);
    const existing = nodes.get(filePath);
    const write = (flags & utils.sftp.OPEN_MODE.WRITE) !== 0;
    const create = (flags & utils.sftp.OPEN_MODE.CREAT) !== 0;
    const truncate = (flags & utils.sftp.OPEN_MODE.TRUNC) !== 0;
    if (existing?.type === "dir" || (parent && nodes.get(parent)?.type !== "dir")) {
      sftp.status(reqId, STATUS_NO_SUCH_FILE);
      return;
    }
    if (!existing && !(write && create)) {
      sftp.status(reqId, STATUS_NO_SUCH_FILE);
      return;
    }
    if (!existing || truncate) {
      nodes.set(filePath, { type: "file", data: Buffer.alloc(0), mtime: nowSeconds() });
    }
    const handle = nextHandleId();
    handles.set(handle, { kind: "file", filePath });
    sftp.handle(reqId, handleBuffer(handle));
  });

  sftp.on("WRITE", (reqId, handle, offset, data) => {
    const open = handles.get(readHandle(handle));
    if (!open || open.kind !== "file") {
      sftp.status(reqId, STATUS_NO_SUCH_FILE);
      return;
    }
    const node = nodes.get(open.filePath);
    if (!node || node.type !== "file") {
      sftp.status(reqId, STATUS_NO_SUCH_FILE);
      return;
    }
    const end = offset + data.length;
    const next = end > node.data.length ? Buffer.alloc(end) : Buffer.from(node.data);
    node.data.copy(next);
    data.copy(next, offset);
    node.data = next;
    node.mtime = nowSeconds();
    sftp.status(reqId, STATUS_OK);
  });

  sftp.on("READ", (reqId, handle, offset, length) => {
    const open = handles.get(readHandle(handle));
    const node = open?.kind === "file" ? nodes.get(open.filePath) : undefined;
    if (!node || node.type !== "file") {
      sftp.status(reqId, STATUS_NO_SUCH_FILE);
      return;
    }
    if (offset >= node.data.length) {
      sftp.status(reqId, STATUS_EOF);
      return;
    }
    sftp.data(reqId, node.data.subarray(offset, offset + length));
  });

  sftp.on("FSTAT", (reqId, handle) => {
    const open = handles.get(readHandle(handle));
    if (!open || open.kind !== "file") {
      sftp.status(reqId, STATUS_NO_SUCH_FILE);
      return;
    }
    sftp.attrs(reqId, attrsFor(nodes.get(open.filePath)));
  });

  sftp.on("STAT", (reqId, requestPath) => replyStat(sftp, nodes, reqId, requestPath));
  sftp.on("LSTAT", (reqId, requestPath) => replyStat(sftp, nodes, reqId, requestPath));

  sftp.on("OPENDIR", (reqId, requestPath) => {
    const dirPath = normalizeRemoteDirectory(requestPath);
    const node = nodes.get(dirPath);
    if (!node || node.type !== "dir") {
      sftp.status(reqId, STATUS_NO_SUCH_FILE);
      return;
    }
    const handle = nextHandleId();
    handles.set(handle, { kind: "dir", dirPath, sent: false });
    sftp.handle(reqId, handleBuffer(handle));
  });

  sftp.on("READDIR", (reqId, handle) => {
    const open = handles.get(readHandle(handle));
    if (!open || open.kind !== "dir") {
      sftp.status(reqId, STATUS_NO_SUCH_FILE);
      return;
    }
    if (open.sent) {
      sftp.status(reqId, STATUS_EOF);
      return;
    }
    open.sent = true;
    const prefix = open.dirPath === "/" ? "/" : `${open.dirPath}/`;
    const names = [...nodes.keys()]
      .filter((nodePath) => nodePath.startsWith(prefix) && nodePath !== open.dirPath)
      .map((nodePath) => nodePath.slice(prefix.length))
      .filter((name) => name.length > 0 && !name.includes("/"))
      .map((name) => {
        const node = nodes.get(`${prefix}${name}`);
        return {
          filename: name,
          longname: name,
          attrs: attrsFor(node),
        };
      });
    if (names.length === 0) {
      sftp.status(reqId, STATUS_EOF);
      return;
    }
    sftp.name(reqId, names);
  });

  sftp.on("REMOVE", (reqId, requestPath) => {
    const filePath = normalizeRemoteDirectory(requestPath);
    const node = nodes.get(filePath);
    if (!node || node.type !== "file") {
      sftp.status(reqId, STATUS_NO_SUCH_FILE);
      return;
    }
    nodes.delete(filePath);
    sftp.status(reqId, STATUS_OK);
  });

  sftp.on("CLOSE", (reqId, handle) => {
    handles.delete(readHandle(handle));
    sftp.status(reqId, STATUS_OK);
  });

  sftp.on("SETSTAT", (reqId) => sftp.status(reqId, STATUS_OK));
  sftp.on("FSETSTAT", (reqId) => sftp.status(reqId, STATUS_OK));
}

function replyStat(
  sftp: SFTPWrapper,
  nodes: Map<string, MemoryNode>,
  reqId: number,
  requestPath: string
): void {
  let filePath: string;
  try {
    filePath = normalizeRemoteDirectory(requestPath);
  } catch {
    sftp.status(reqId, STATUS_NO_SUCH_FILE);
    return;
  }
  const node = nodes.get(filePath);
  if (!node) {
    sftp.status(reqId, STATUS_NO_SUCH_FILE);
    return;
  }
  sftp.attrs(reqId, attrsFor(node));
}

function attrsFor(node: MemoryNode | undefined) {
  const mtime = node?.mtime ?? nowSeconds();
  if (!node || node.type === "dir") {
    return { mode: S_IFDIR | 0o755, uid: 0, gid: 0, size: 0, atime: mtime, mtime };
  }
  return {
    mode: S_IFREG | 0o644,
    uid: 0,
    gid: 0,
    size: node.data.length,
    atime: mtime,
    mtime,
  };
}

function parentPath(filePath: string): string | null {
  if (filePath === "/") {
    return null;
  }
  const parent = filePath.slice(0, filePath.lastIndexOf("/"));
  return parent.length === 0 ? "/" : parent;
}

function handleBuffer(handle: number): Buffer {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32BE(handle);
  return buffer;
}

function readHandle(handle: Buffer): number {
  return handle.readUInt32BE(0);
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

async function closeServer(server: Server): Promise<void> {
  const index = servers.indexOf(server);
  if (index >= 0) {
    servers.splice(index, 1);
  }
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
}
