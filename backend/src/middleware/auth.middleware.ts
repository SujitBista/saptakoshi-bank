import type { NextFunction, Request, Response } from "express";
import { USER_ROLES, normalizeUserRole } from "@saptakoshi/shared";
import { verifyToken } from "../auth/jwt";
import { findAuthStatus } from "../repositories/user.repository";
import { touchUserSession } from "../repositories/user-session.repository";
import { signOutDescription } from "../services/admin-auth.service";
import { recordUserActivity } from "../services/user-activity.service";

export interface AuthenticatedUser {
  id: number;
  email: string;
  role: string;
  branch_id: number | null;
  sessionId?: string;
}

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthenticatedUser;
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  let payload: ReturnType<typeof verifyToken>;

  try {
    payload = verifyToken(header.slice(7));
  } catch {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const session = await touchUserSession(payload.sid, payload.sub);

    if (session === "idle") {
      void recordUserActivity({
        userId: payload.sub,
        action: "SIGNED_OUT",
        description: signOutDescription(payload.role, "idle"),
      });
    }

    if (session !== "active") {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const account = await findAuthStatus(payload.sub);

    if (!account?.is_active) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
  } catch (error) {
    next(error);
    return;
  }

  req.user = {
    id: payload.sub,
    email: payload.email,
    role: normalizeUserRole(payload.role),
    branch_id: payload.branchId,
    sessionId: payload.sid,
  };
  next();
}

export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (req.user?.role !== USER_ROLES.ADMIN) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  next();
}
