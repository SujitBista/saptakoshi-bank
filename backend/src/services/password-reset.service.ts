import { USER_ROLES, getPasswordPolicyError } from "@saptakoshi/shared";
import {
  createPasswordResetToken,
  getPasswordResetExpiry,
  hashPasswordResetToken,
  PASSWORD_RESET_MAX_REQUESTS_PER_HOUR,
} from "../auth/password-reset-token";
import { comparePassword, hashPassword } from "../auth/password";
import { withTransaction } from "../config/database";
import * as passwordResetTokenRepository from "../repositories/password-reset-token.repository";
import * as userRepository from "../repositories/user.repository";
import * as userSessionRepository from "../repositories/user-session.repository";
import { AuthError } from "./admin-auth.service";
import {
  buildPasswordResetUrl,
  sendPasswordResetEmail,
} from "./mail.service";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVALID_RESET_LINK = "This reset link is invalid or has expired";

export interface PasswordResetTokenStatus {
  username: string;
  email: string;
}

export interface PasswordResetRequestResult {
  userId: number | null;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function requireResetToken(token: string | undefined): string {
  const value = token?.trim() ?? "";

  if (!value) {
    throw new AuthError(INVALID_RESET_LINK);
  }

  return value;
}

function resetPathForRole(role: string): string {
  return role === USER_ROLES.ADMIN
    ? "/admin/forgot-password/reset"
    : "/reset-password";
}

async function loadValidResetToken(token: string) {
  const hashed = hashPasswordResetToken(token);
  const row =
    await passwordResetTokenRepository.findValidPasswordResetTokenByHash(hashed);

  if (!row || !row.is_active) {
    throw new AuthError(INVALID_RESET_LINK);
  }

  return row;
}

export async function requestPasswordReset(
  email: string
): Promise<PasswordResetRequestResult> {
  const normalized = normalizeEmail(email);

  if (!normalized) {
    throw new AuthError("Email is required");
  }

  if (!EMAIL_PATTERN.test(normalized)) {
    throw new AuthError("Enter a valid email address");
  }

  const user = await userRepository.findByEmail(normalized);

  if (!user || !user.is_active) {
    return { userId: null };
  }

  const recentCount =
    await passwordResetTokenRepository.countRecentPasswordResetTokens(
      user.id,
      new Date(Date.now() - 60 * 60 * 1000)
    );

  if (recentCount >= PASSWORD_RESET_MAX_REQUESTS_PER_HOUR) {
    return { userId: user.id };
  }

  const token = createPasswordResetToken();
  await passwordResetTokenRepository.insertPasswordResetToken({
    userId: user.id,
    tokenHash: hashPasswordResetToken(token),
    expiresAt: getPasswordResetExpiry(),
  });

  await sendPasswordResetEmail({
    to: user.email,
    fullName: user.full_name,
    resetUrl: buildPasswordResetUrl(resetPathForRole(user.role), token),
  });

  return { userId: user.id };
}

export async function getPasswordResetTokenStatus(
  token: string | undefined
): Promise<PasswordResetTokenStatus> {
  const row = await loadValidResetToken(requireResetToken(token));

  return {
    username: row.username,
    email: row.email,
  };
}

export async function resetPasswordWithToken(
  token: string | undefined,
  password: string | undefined
): Promise<{ userId: number; fullName: string }> {
  const row = await loadValidResetToken(requireResetToken(token));
  const nextPassword = password?.trim() ?? "";
  const policyError = getPasswordPolicyError(nextPassword, {
    label: "Password",
    username: row.username,
    email: row.email,
  });

  if (policyError) {
    throw new AuthError(policyError);
  }

  const matchesCurrent = await comparePassword(nextPassword, row.password_hash);
  if (matchesCurrent) {
    throw new AuthError("New password must be different from the current password");
  }

  const passwordHash = await hashPassword(nextPassword);

  await withTransaction(async (executor) => {
    const markedUsed = await passwordResetTokenRepository.markPasswordResetTokenUsed(
      row.id,
      executor
    );

    if (!markedUsed) {
      throw new AuthError(INVALID_RESET_LINK);
    }

    const updated = await userRepository.updatePassword(
      row.user_id,
      passwordHash,
      false,
      executor
    );

    if (!updated) {
      throw new AuthError(INVALID_RESET_LINK);
    }

    await passwordResetTokenRepository.invalidatePasswordResetTokensForUser(
      row.user_id,
      executor
    );
    await userSessionRepository.revokeAllUserSessions(row.user_id, executor);
  });

  return {
    userId: row.user_id,
    fullName: row.full_name,
  };
}
