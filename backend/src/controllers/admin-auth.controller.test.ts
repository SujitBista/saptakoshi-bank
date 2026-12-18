import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "@saptakoshi/shared";
import { login } from "./admin-auth.controller";
import * as adminAuthService from "../services/admin-auth.service";
import * as userActivityService from "../services/user-activity.service";

vi.mock("../services/admin-auth.service", () => ({
  login: vi.fn(),
  logout: vi.fn(),
  signOutDescription: vi.fn(),
  AuthError: class AuthError extends Error {},
}));

vi.mock("../services/user.service", () => ({
  changeOwnPassword: vi.fn(),
  UserError: class UserError extends Error {},
}));

vi.mock("../services/user-activity.service", () => ({
  recordUserActivity: vi.fn(),
}));

function createMockResponse() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  } as unknown as Response;

  vi.mocked(res.status).mockReturnValue(res);
  return res;
}

describe("admin login activity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("records the sign-in with the client IP address", async () => {
    vi.mocked(adminAuthService.login).mockResolvedValue({
      token: "token",
      user: {
        id: 4,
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

    const req = {
      body: { email: "ram@saptakoshi.com", password: "secret" },
      headers: { "x-forwarded-for": "203.0.113.44" },
      socket: { remoteAddress: "127.0.0.1" },
    } as unknown as Request;
    const res = createMockResponse();

    await login(req, res);

    expect(userActivityService.recordUserActivity).toHaveBeenCalledWith({
      userId: 4,
      action: "SIGNED_IN",
      description: "Signed in to the staff portal",
      ipAddress: "203.0.113.44",
    });
    expect(res.json).toHaveBeenCalled();
  });
});
