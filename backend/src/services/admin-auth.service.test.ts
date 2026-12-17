import { beforeEach, describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "@saptakoshi/shared";
import * as password from "../auth/password";
import * as jwt from "../auth/jwt";
import * as userRepository from "../repositories/user.repository";
import * as userSessionRepository from "../repositories/user-session.repository";
import { AuthError, login, logout } from "../services/admin-auth.service";

vi.mock("../repositories/user.repository");
vi.mock("../repositories/user-session.repository");
vi.mock("../auth/password");
vi.mock("../auth/jwt");

const mockUser: userRepository.UserWithBranchRow = {
  id: 1,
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

describe("admin-auth.service login", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(jwt.signToken).mockReturnValue("test-token");
    vi.mocked(jwt.getSessionExpiry).mockReturnValue(new Date("2026-12-24T00:00:00.000Z"));
  });

  it("returns token and user with branch info for valid credentials", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue(mockUser);
    vi.mocked(password.comparePassword).mockResolvedValue(true);

    const result = await login("ram@saptakoshi.com", "password123");

    expect(result).toEqual({
      token: "test-token",
      user: {
        id: 1,
        fullName: "Ram Sharma",
        username: "ram",
        email: "ram@saptakoshi.com",
        role: USER_ROLES.MAKER,
        branchId: 1,
        branchCode: "BRT001",
        branchName: "Biratnagar Main Branch",
        mustResetPassword: false,
      },
    });
    expect(userSessionRepository.createUserSession).toHaveBeenCalledWith({
      id: expect.any(String),
      userId: 1,
      expiresAt: new Date("2026-12-24T00:00:00.000Z"),
    });
    expect(jwt.signToken).toHaveBeenCalledWith({
      sub: 1,
      email: "ram@saptakoshi.com",
      role: USER_ROLES.MAKER,
      branchId: 1,
      sid: expect.any(String),
    });
  });

  it("rejects unknown email", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue(null);

    await expect(login("missing@saptakoshi.com", "password123")).rejects.toThrow(
      new AuthError("Invalid credentials")
    );
  });

  it("rejects inactive users", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue({
      ...mockUser,
      is_active: false,
    });

    await expect(login("inactive@saptakoshi.com", "password123")).rejects.toThrow(
      new AuthError("Account is inactive")
    );
  });

  it("rejects wrong password", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue(mockUser);
    vi.mocked(password.comparePassword).mockResolvedValue(false);

    await expect(login("ram@saptakoshi.com", "wrong-password")).rejects.toThrow(
      new AuthError("Invalid credentials")
    );
  });

  it("rejects teller login when branch assignment is missing", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue({
      ...mockUser,
      role: USER_ROLES.TELLER,
      branch_id: null,
      branch_code: null,
      branch_name: null,
    });
    vi.mocked(password.comparePassword).mockResolvedValue(true);

    await expect(login("ram@saptakoshi.com", "password123")).rejects.toThrow(
      new AuthError("Account is missing a branch assignment. Contact an administrator.")
    );
    expect(userSessionRepository.createUserSession).not.toHaveBeenCalled();
  });
});

describe("admin-auth.service logout", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("revokes an active session", async () => {
    vi.mocked(userSessionRepository.revokeUserSession).mockResolvedValue("revoked");

    await expect(logout("11111111-1111-4111-8111-111111111111", 1)).resolves.toBe(
      "revoked"
    );
  });

  it("treats an already revoked session as logged out", async () => {
    vi.mocked(userSessionRepository.revokeUserSession).mockResolvedValue(
      "already_revoked"
    );

    await expect(logout("11111111-1111-4111-8111-111111111111", 1)).resolves.toBe(
      "already_revoked"
    );
  });

  it("rejects an unknown session", async () => {
    vi.mocked(userSessionRepository.revokeUserSession).mockResolvedValue("missing");

    await expect(logout("11111111-1111-4111-8111-111111111111", 1)).rejects.toThrow(
      new AuthError("Session is no longer valid")
    );
  });
});
