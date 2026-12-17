import { IDLE_TIMEOUT_MS } from "@saptakoshi/shared";

export const SESSION_TOUCH_INTERVAL_MS = 30 * 1000;

export type SessionFreshness = "ended" | "idle" | "refresh" | "active";

export function classifySession(input: {
  revokedAt: Date | null;
  expiresAt: Date;
  lastSeenAt: Date;
  now: Date;
}): SessionFreshness {
  if (
    input.revokedAt !== null ||
    input.expiresAt.getTime() <= input.now.getTime()
  ) {
    return "ended";
  }

  const idleMs = input.now.getTime() - input.lastSeenAt.getTime();

  if (idleMs >= IDLE_TIMEOUT_MS) {
    return "idle";
  }

  if (idleMs >= SESSION_TOUCH_INTERVAL_MS) {
    return "refresh";
  }

  return "active";
}
