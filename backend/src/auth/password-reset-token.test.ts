import { describe, expect, it } from "vitest";
import {
  createPasswordResetToken,
  getPasswordResetExpiry,
  hashPasswordResetToken,
  PASSWORD_RESET_TOKEN_TTL_MS,
} from "./password-reset-token";

describe("password reset tokens", () => {
  it("creates a unique hex token and a stable hash", () => {
    const first = createPasswordResetToken();
    const second = createPasswordResetToken();

    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(second).not.toBe(first);
    expect(hashPasswordResetToken(first)).toBe(hashPasswordResetToken(first));
    expect(hashPasswordResetToken(first)).not.toBe(first);
  });

  it("expires tokens after one hour", () => {
    const now = new Date("2026-12-31T08:00:00.000Z");

    expect(getPasswordResetExpiry(now).toISOString()).toBe(
      new Date(now.getTime() + PASSWORD_RESET_TOKEN_TTL_MS).toISOString()
    );
  });
});
