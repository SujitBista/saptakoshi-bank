import { beforeEach, describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "@saptakoshi/shared";
import { comparePassword, hashPassword } from "../auth/password";
import type { AuthenticatedUser } from "../middleware/auth.middleware";
import * as userRepository from "../repositories/user.repository";
import {
  changeOwnPassword,
  createUser,
  resetUserPassword,
} from "./user.service";

vi.mock("../repositories/user.repository");
vi.mock("../repositories/branch.repository");
vi.mock("../auth/password");

const employee: userRepository.UserWithBranchRow = {
  id: 7,
  branch_id: 1,
  full_name: "Ram Sharma",
  username: "ram",
  email: "ram.sharma@saptakoshi.com",
  password_hash: "hashed-password",
  role: USER_ROLES.MAKER,
  is_active: true,
  must_reset_password: false,
  created_at: new Date("2026-06-18T00:00:00.000Z"),
  updated_at: new Date("2026-06-18T00:00:00.000Z"),
  branch_code: "BRT001",
  branch_name: "Biratnagar Branch",
};

const actor: AuthenticatedUser = {
  id: employee.id,
  email: employee.email,
  role: employee.role,
  branch_id: employee.branch_id,
};

describe("password changes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects a weak temporary password when creating a user", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue(null);

    await expect(
      createUser({
        fullName: "Ram Sharma",
        username: "ram",
        email: "ram.sharma@saptakoshi.com",
        password: "Password1!",
        role: USER_ROLES.ADMIN,
      })
    ).rejects.toEqual(
      expect.objectContaining({
        message:
          "Temporary password is too easy to guess. Choose a password that is harder to predict.",
      })
    );
    expect(hashPassword).not.toHaveBeenCalled();
  });

  it("rejects a temporary password that contains the new user's username", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue(null);

    await expect(
      createUser({
        fullName: "Ram Sharma",
        username: "ram",
        email: "ram.sharma@saptakoshi.com",
        password: "Ram#2026a",
        role: USER_ROLES.ADMIN,
      })
    ).rejects.toEqual(
      expect.objectContaining({
        message: "Temporary password must not contain the username or email",
      })
    );
  });

  it("stores a strong temporary password and requires a reset", async () => {
    vi.mocked(userRepository.findByEmail).mockResolvedValue(null);
    vi.mocked(hashPassword).mockResolvedValue("hashed");
    vi.mocked(userRepository.create).mockResolvedValue(employee);

    await createUser({
      fullName: "Ram Sharma",
      username: "ram",
      email: "ram.sharma@saptakoshi.com",
      password: "  Winter#Lake92  ",
      role: USER_ROLES.ADMIN,
    });

    expect(hashPassword).toHaveBeenCalledWith("Winter#Lake92");
    expect(userRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        passwordHash: "hashed",
        mustResetPassword: true,
        email: "ram.sharma@saptakoshi.com",
      })
    );
  });

  it("rejects a weak password when an admin resets a user", async () => {
    vi.mocked(userRepository.findById).mockResolvedValue(employee);

    await expect(
      resetUserPassword(employee.id, { password: "password" })
    ).rejects.toEqual(
      expect.objectContaining({
        message:
          "Password must include an uppercase letter, a number, and a symbol",
      })
    );
    expect(hashPassword).not.toHaveBeenCalled();
  });

  it("rejects a new password that matches the current password", async () => {
    vi.mocked(userRepository.findById).mockResolvedValue(employee);
    vi.mocked(comparePassword).mockResolvedValue(true);

    await expect(
      changeOwnPassword(actor, {
        currentPassword: "Winter#Lake92",
        newPassword: "winter#LAKE92",
      })
    ).rejects.toEqual(
      expect.objectContaining({
        message: "New password must be different from the current password",
      })
    );
    expect(hashPassword).not.toHaveBeenCalled();
  });

  it("rejects a weak replacement even when the current password is correct", async () => {
    vi.mocked(userRepository.findById).mockResolvedValue(employee);

    await expect(
      changeOwnPassword(actor, {
        currentPassword: "old-password",
        newPassword: "Password1!",
      })
    ).rejects.toEqual(
      expect.objectContaining({
        message:
          "New password is too easy to guess. Choose a password that is harder to predict.",
      })
    );
    expect(comparePassword).not.toHaveBeenCalled();
  });

  it("updates the password when the new one meets the policy", async () => {
    vi.mocked(userRepository.findById).mockResolvedValue(employee);
    vi.mocked(comparePassword).mockResolvedValue(true);
    vi.mocked(hashPassword).mockResolvedValue("new-hash");
    vi.mocked(userRepository.updatePassword).mockResolvedValue({
      ...employee,
      must_reset_password: false,
    });

    const result = await changeOwnPassword(actor, {
      currentPassword: "OldPassword#1",
      newPassword: "Winter#Lake92",
    });

    expect(hashPassword).toHaveBeenCalledWith("Winter#Lake92");
    expect(userRepository.updatePassword).toHaveBeenCalledWith(
      employee.id,
      "new-hash",
      false
    );
    expect(result.mustResetPassword).toBe(false);
  });
});
