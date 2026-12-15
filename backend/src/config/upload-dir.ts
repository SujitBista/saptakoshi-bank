import path from "node:path";

const DEFAULT_UPLOAD_DIR = path.join(process.cwd(), "uploads");

export function getUploadDir(): string {
  return path.resolve(process.env.UPLOAD_DIR?.trim() || DEFAULT_UPLOAD_DIR);
}
