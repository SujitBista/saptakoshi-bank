import { beforeEach, describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "@saptakoshi/shared";
import { hashPasswordResetToken } from "../auth/password-reset-token";
import * as password from "../auth/password";
import { withTransaction } from "../config/database";
import * as passwordResetTokenRepository from "../repositories/password-reset-token.repository";
import * as userRepository from "../repositories/user.repository";
import * as userSessionRepository from "../repositories/user-session.repository";
import { AuthError } from "./admin-auth.service";
import * as mailService from "./mail.service";
import {
  getPasswordResetTokenStatus,
  requestPasswordReset,
  resetPasswordWithToken,
} from "./password-reset.service";

vi.mock("../repositories/user.repository");
vi.mock("../repositories/password-reset-token.repository");
vi.mock("../repositories/user-session.repository");
vi.mock("../auth/password");
vi.mock("../config/database", () => ({
  withTransaction: vi.fn(),
}));
vi.mock("./mail.service", () => ({
  sendPasswordResetEmail: vi.fn(),
  buildPasswordResetUrl: vi.fn(
    (path: string, token: string) => `http://127.0.0.1:8081${path}?token=${token}`
  ),
}));

const staffUser: userRepository.UserWithBranchRow = {
  id: 5,
  branch_id: 1,
  full_name: "Ram Sharma",
  username: "ram",
  email: "ram@saptakoshi.com",
  password_hash: "hashed-password",
  role: USER_ROLES.MAKER,
  is_active: true,
  must_reset_password: false,
  created_at: new Date(),
  updated_at: new Date(),
  branch_code: "BRT001",
  branch_name: "Biratnagar Main Branch",
};

const adminUser: userRepository.UserWithBranchRow = {
  ...staffUser,
  id: 1,
  full_name: "Admin",
  username: "admin",
  email: "admin@saptakoshi.com",
  role: USER_ROLES.ADMIN,
  branch_id: null,
  branch_code: null,
  branch_name: null,
};

const validTokenRow: passwordResetTokenRepository.PasswordResetTokenWithUserRow = {
  id: 9,
  user_id: staffUser.id,
  token_hash: "hashed-token",
  expires_at: new Date(Date.now() + 60_000),
  used_at: null,
  created_at: new Date(),
  username: staffUser.username,
  email: staffUser.email,
  role: staffUser.role,
  is_active: true,
  password_hash: staffUser.password_hash,
  full_name: staffUser.full_name,
};

describe("password-reset.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(withTransaction).mockImplementation(async (callback) =>
      callback({ query: vi.fn() })
    );
  });

  it("sends a staff reset link for an active user", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue(staffUser);
    vi.mocked(
      passwordResetTokenRepository.countRecentPasswordResetTokens
    ).mockResolvedValue(0);

    const result = await requestPasswordReset(" Ram@Saptakoshi.com ");

    expect(result).toEqual({ userId: 5 });
    expect(passwordResetTokenRepository.insertPasswordResetToken).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 5,
        tokenHash: expect.any(String),
        expiresAt: expect.any(Date),
      })
    );
    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledWith({
      to: "ram@saptakoshi.com",
      fullName: "Ram Sharma",
      resetUrl: expect.stringContaining("/reset-password?token="),
    });
  });

  it("sends an admin reset link for an admin account", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue(adminUser);
    vi.mocked(
      passwordResetTokenRepository.countRecentPasswordResetTokens
    ).mockResolvedValue(0);

    await requestPasswordReset("admin@saptakoshi.com");

    expect(mailService.sendPasswordResetEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        resetUrl: expect.stringContaining("/admin/forgot-password/reset?token="),
      })
    );
  });

  it("does not reveal whether an email is registered", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue(null);

    await expect(requestPasswordReset("missing@saptakoshi.com")).resolves.toEqual({
      userId: null,
    });
    expect(mailService.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("does not send a reset email for an inactive account", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue({
      ...staffUser,
      is_active: false,
    });

    await expect(requestPasswordReset(staffUser.email)).resolves.toEqual({
      userId: null,
    });
    expect(mailService.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("rejects an invalid email address", async () => {
    await expect(requestPasswordReset("not-an-email")).rejects.toThrow(
      new AuthError("Enter a valid email address")
    );
  });

  it("returns the account identity for a valid reset token", async () => {
    vi.mocked(
      passwordResetTokenRepository.findValidPasswordResetTokenByHash
    ).mockResolvedValue(validTokenRow);

    await expect(getPasswordResetTokenStatus("plain-token")).resolves.toEqual({
      username: "ram",
      email: "ram@saptakoshi.com",
    });
    expect(
      passwordResetTokenRepository.findValidPasswordResetTokenByHash
    ).toHaveBeenCalledWith(hashPasswordResetToken("plain-token"));
  });

  it("rejects an expired or unknown reset token", async () => {
    vi.mocked(
      passwordResetTokenRepository.findValidPasswordResetTokenByHash
    ).mockResolvedValue(null);

    await expect(getPasswordResetTokenStatus("missing")).rejects.toThrow(
      new AuthError("This reset link is invalid or has expired")
    );
  });

  it("updates the password, consumes the token, and revokes sessions", async () => {
    vi.mocked(
      passwordResetTokenRepository.findValidPasswordResetTokenByHash
    ).mockResolvedValue(validTokenRow);
    vi.mocked(password.comparePassword).mockResolvedValue(false);
    vi.mocked(password.hashPassword).mockResolvedValue("new-hash");
    vi.mocked(passwordResetTokenRepository.markPasswordResetTokenUsed).mockResolvedValue(
      true
    );
    vi.mocked(userRepository.updatePassword).mockResolvedValue(staffUser);

    await expect(
      resetPasswordWithToken("plain-token", "Winter#Lake92")
    ).resolves.toEqual({
      userId: 5,
      fullName: "Ram Sharma",
    });

    expect(userRepository.updatePassword).toHaveBeenCalledWith(
      5,
      "new-hash",
      false,
      expect.any(Object)
    );
    expect(
      passwordResetTokenRepository.invalidatePasswordResetTokensForUser
    ).toHaveBeenCalledWith(5, expect.any(Object));
    expect(userSessionRepository.revokeAllUserSessions).toHaveBeenCalledWith(
      5,
      expect.any(Object)
    );
  });

  it("rejects a weak replacement password", async () => {
    vi.mocked(
      passwordResetTokenRepository.findValidPasswordResetTokenByHash
    ).mockResolvedValue(validTokenRow);

    await expect(resetPasswordWithToken("plain-token", "password")).rejects.toThrow(
      AuthError
    );
    expect(password.hashPassword).not.toHaveBeenCalled();
  });
});
