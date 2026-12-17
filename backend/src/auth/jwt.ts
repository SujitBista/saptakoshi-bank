import jwt from "jsonwebtoken";

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const SESSION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface JwtPayload {
  sub: number;
  email: string;
  role: string;
  branchId: number | null;
  sid: string;
}

export function getSessionExpiry(from = new Date()): Date {
  return new Date(from.getTime() + SESSION_TTL_SECONDS * 1000);
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return secret;
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: SESSION_TTL_SECONDS });
}

export function verifyToken(token: string): JwtPayload {
  const payload = jwt.verify(token, getJwtSecret());

  if (typeof payload === "string") {
    throw new Error("Invalid token payload");
  }

  const branchId =
    payload.branchId === null || payload.branchId === undefined
      ? null
      : Number(payload.branchId);
  const sid = typeof payload.sid === "string" ? payload.sid : "";

  if (!SESSION_ID_PATTERN.test(sid)) {
    throw new Error("Invalid session");
  }

  return {
    sub: Number(payload.sub),
    email: String(payload.email),
    role: String(payload.role),
    branchId: Number.isNaN(branchId) ? null : branchId,
    sid,
  };
}
