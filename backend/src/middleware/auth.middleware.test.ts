import type { NextFunction, Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "@saptakoshi/shared";
import { signToken } from "../auth/jwt";
import { requireAdmin, requireAuth } from "../middleware/auth.middleware";
import * as userRepository from "../repositories/user.repository";
import * as userSessionRepository from "../repositories/user-session.repository";
import * as userActivityService from "../services/user-activity.service";

vi.mock("../repositories/user-session.repository");
vi.mock("../repositories/user.repository");
vi.mock("../services/user-activity.service", () => ({
  recordUserActivity: vi.fn(),
}));

const SESSION_ID = "11111111-1111-4111-8111-111111111111";

function createMockResponse() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  } as unknown as Response;

  vi.mocked(res.status).mockReturnValue(res);
  return res;
}

describe("auth middleware", () => {
  let next: NextFunction;

  beforeEach(() => {
    next = vi.fn();
    vi.mocked(userSessionRepository.touchUserSession).mockResolvedValue("active");
    vi.mocked(userRepository.findAuthStatus).mockResolvedValue({
      id: 7,
      is_active: true,
    });
  });

  it("requireAuth sets req.user from a valid bearer token", async () => {
    const token = signToken({
      sub: 7,
      email: "admin@saptakoshi.com",
      role: USER_ROLES.ADMIN,
      branchId: null,
      sid: SESSION_ID,
    });

    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as Request;
    const res = createMockResponse();

    await requireAuth(req, res, next);

    expect(userSessionRepository.touchUserSession).toHaveBeenCalledWith(
      SESSION_ID,
      7
    );
    expect(req.user).toEqual({
      id: 7,
      email: "admin@saptakoshi.com",
      role: USER_ROLES.ADMIN,
      branch_id: null,
      sessionId: SESSION_ID,
    });
    expect(next).toHaveBeenCalled();
  });

  it("requireAuth rejects an idle session and records the sign-out", async () => {
    vi.mocked(userSessionRepository.touchUserSession).mockResolvedValue("idle");
    const token = signToken({
      sub: 7,
      email: "admin@saptakoshi.com",
      role: USER_ROLES.ADMIN,
      branchId: null,
      sid: SESSION_ID,
    });
    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as Request;
    const res = createMockResponse();

    await requireAuth(req, res, next);

    expect(userActivityService.recordUserActivity).toHaveBeenCalledWith({
      userId: 7,
      action: "SIGNED_OUT",
      description: "Signed out of the admin portal after inactivity",
    });
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("requireAuth rejects an inactive user", async () => {
    vi.mocked(userRepository.findAuthStatus).mockResolvedValue({
      id: 7,
      is_active: false,
    });
    const token = signToken({
      sub: 7,
      email: "admin@saptakoshi.com",
      role: USER_ROLES.ADMIN,
      branchId: null,
      sid: SESSION_ID,
    });
    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as Request;
    const res = createMockResponse();

    await requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    expect(next).not.toHaveBeenCalled();
  });

  it("requireAuth rejects a revoked session", async () => {
    vi.mocked(userSessionRepository.touchUserSession).mockResolvedValue("inactive");
    const token = signToken({
      sub: 7,
      email: "admin@saptakoshi.com",
      role: USER_ROLES.ADMIN,
      branchId: null,
      sid: SESSION_ID,
    });
    const req = {
      headers: { authorization: `Bearer ${token}` },
    } as Request;
    const res = createMockResponse();

    await requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    expect(next).not.toHaveBeenCalled();
  });

  it("requireAuth rejects missing authorization header", async () => {
    const req = { headers: {} } as Request;
    const res = createMockResponse();

    await requireAuth(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Unauthorized" });
    expect(next).not.toHaveBeenCalled();
  });

  it("requireAdmin allows ADMIN users", () => {
    const req = {
      user: {
        id: 1,
        email: "admin@saptakoshi.com",
        role: USER_ROLES.ADMIN,
        branch_id: null,
      },
    } as Request;
    const res = createMockResponse();

    requireAdmin(req, res, next);

    expect(next).toHaveBeenCalled();
  });

  it("requireAdmin denies MAKER role", () => {
    const req = {
      user: {
        id: 2,
        email: "ram@saptakoshi.com",
        role: USER_ROLES.MAKER,
        branch_id: 1,
      },
    } as Request;
    const res = createMockResponse();

    requireAdmin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: "Forbidden" });
    expect(next).not.toHaveBeenCalled();
  });
});
