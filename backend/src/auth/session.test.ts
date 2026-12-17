import { IDLE_TIMEOUT_MS } from "@saptakoshi/shared";
import { describe, expect, it } from "vitest";
import { SESSION_TOUCH_INTERVAL_MS, classifySession } from "./session";

const now = new Date("2026-12-17T04:00:00.000Z");

function atOffset(ms: number): Date {
  return new Date(now.getTime() + ms);
}

describe("classifySession", () => {
  it("keeps a session that was used recently", () => {
    expect(
      classifySession({
        revokedAt: null,
        expiresAt: atOffset(60_000),
        lastSeenAt: atOffset(-1_000),
        now,
      })
    ).toBe("active");
  });

  it("refreshes a session that is still inside the idle window", () => {
    expect(
      classifySession({
        revokedAt: null,
        expiresAt: atOffset(60_000),
        lastSeenAt: atOffset(-SESSION_TOUCH_INTERVAL_MS),
        now,
      })
    ).toBe("refresh");
  });

  it("ends a session after the idle timeout", () => {
    expect(
      classifySession({
        revokedAt: null,
        expiresAt: atOffset(60_000),
        lastSeenAt: atOffset(-IDLE_TIMEOUT_MS),
        now,
      })
    ).toBe("idle");
  });

  it("treats a revoked or expired session as ended", () => {
    expect(
      classifySession({
        revokedAt: now,
        expiresAt: atOffset(60_000),
        lastSeenAt: now,
        now,
      })
    ).toBe("ended");

    expect(
      classifySession({
        revokedAt: null,
        expiresAt: now,
        lastSeenAt: now,
        now,
      })
    ).toBe("ended");
  });
});
