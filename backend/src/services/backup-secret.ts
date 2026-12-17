import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

const SECRET_VERSION = "v1";

let cachedKey: { secret: string; key: Buffer } | null = null;

export function encryptBackupSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    SECRET_VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptBackupSecret(ciphertext: string): string {
  const [version, ivText, tagText, encryptedText] = ciphertext.split(".");
  if (version !== SECRET_VERSION || !ivText || !tagText || !encryptedText) {
    throw new Error("Saved backup server password cannot be read. Save the server password again.");
  }

  try {
    const decipher = createDecipheriv("aes-256-gcm", secretKey(), Buffer.from(ivText, "base64url"));
    decipher.setAuthTag(Buffer.from(tagText, "base64url"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(encryptedText, "base64url")),
      decipher.final(),
    ]);
    return plain.toString("utf8");
  } catch {
    throw new Error("Saved backup server password cannot be read. Save the server password again.");
  }
}

function secretKey(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  if (cachedKey?.secret === secret) {
    return cachedKey.key;
  }
  const key = scryptSync(secret, "saptakoshi-backup-server", 32);
  cachedKey = { secret, key };
  return key;
}
