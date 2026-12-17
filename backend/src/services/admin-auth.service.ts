import { randomUUID } from "node:crypto";
import { USER_ROLES } from "@saptakoshi/shared";
import { comparePassword } from "../auth/password";
import { getSessionExpiry, signToken } from "../auth/jwt";
import * as userRepository from "../repositories/user.repository";
import * as userSessionRepository from "../repositories/user-session.repository";

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

export interface LoginResult {
  token: string;
  user: {
    id: number;
    fullName: string;
    username: string;
    email: string;
    role: string;
    branchId: number | null;
    branchCode: string | null;
    branchName: string | null;
    mustResetPassword: boolean;
  };
}

export async function login(
  email: string,
  password: string
): Promise<LoginResult> {
  const user = await userRepository.findByEmail(email);

  if (!user) {
    throw new AuthError("Invalid credentials");
  }

  if (!user.is_active) {
    throw new AuthError("Account is inactive");
  }

  const passwordMatches = await comparePassword(password, user.password_hash);
  if (!passwordMatches) {
    throw new AuthError("Invalid credentials");
  }

  if (
    (user.role === USER_ROLES.MAKER ||
      user.role === USER_ROLES.CHECKER ||
      user.role === USER_ROLES.TELLER) &&
    !user.branch_id
  ) {
    throw new AuthError(
      "Account is missing a branch assignment. Contact an administrator."
    );
  }

  const sessionId = randomUUID();
  await userSessionRepository.createUserSession({
    id: sessionId,
    userId: user.id,
    expiresAt: getSessionExpiry(),
  });

  const token = signToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    branchId: user.branch_id,
    sid: sessionId,
  });

  return {
    token,
    user: {
      id: user.id,
      fullName: user.full_name,
      username: user.username,
      email: user.email,
      role: user.role,
      branchId: user.branch_id,
      branchCode: user.branch_code,
      branchName: user.branch_name,
      mustResetPassword: user.must_reset_password,
    },
  };
}

export function signOutDescription(
  role: string,
  reason: "idle" | "manual" = "manual"
): string {
  const portal = role === USER_ROLES.ADMIN ? "admin portal" : "staff portal";

  if (reason === "idle") {
    return `Signed out of the ${portal} after inactivity`;
  }

  return `Signed out of the ${portal}`;
}

export async function logout(
  sessionId: string,
  userId: number
): Promise<"revoked" | "already_revoked"> {
  const result = await userSessionRepository.revokeUserSession(sessionId, userId);

  if (result === "missing") {
    throw new AuthError("Session is no longer valid");
  }

  return result;
}
