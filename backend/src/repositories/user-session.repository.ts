import { classifySession } from "../auth/session";
import type { DbExecutor } from "../config/database";
import { query } from "../config/database";

export async function createUserSession(input: {
  id: string;
  userId: number;
  expiresAt: Date;
}): Promise<void> {
  await query(
    `
      INSERT INTO user_sessions (id, user_id, expires_at)
      VALUES ($1, $2, $3)
    `,
    [input.id, input.userId, input.expiresAt]
  );
}

export async function touchUserSession(
  id: string,
  userId: number
): Promise<"active" | "idle" | "inactive"> {
  const rows = await query<{
    revoked_at: Date | null;
    expires_at: Date;
    last_seen_at: Date;
    db_now: Date;
  }>(
    `
      SELECT revoked_at, expires_at, last_seen_at, NOW() AS db_now
      FROM user_sessions
      WHERE id = $1 AND user_id = $2
    `,
    [id, userId]
  );

  const row = rows[0];
  if (!row) return "inactive";

  const decision = classifySession({
    revokedAt: row.revoked_at,
    expiresAt: row.expires_at,
    lastSeenAt: row.last_seen_at,
    now: row.db_now,
  });

  if (decision === "ended") {
    return "inactive";
  }

  if (decision === "idle") {
    const revoked = await revokeUserSession(id, userId);
    return revoked === "revoked" ? "idle" : "inactive";
  }

  if (decision === "refresh") {
    await query(
      `
        UPDATE user_sessions
        SET last_seen_at = NOW()
        WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
      `,
      [id, userId]
    );
  }

  return "active";
}

export async function revokeUserSession(
  id: string,
  userId: number
): Promise<"revoked" | "already_revoked" | "missing"> {
  const revoked = await query<{ id: string }>(
    `
      UPDATE user_sessions
      SET revoked_at = NOW()
      WHERE id = $1
        AND user_id = $2
        AND revoked_at IS NULL
      RETURNING id
    `,
    [id, userId]
  );

  if (revoked.length > 0) {
    return "revoked";
  }

  const existing = await query<{ id: string }>(
    `
      SELECT id
      FROM user_sessions
      WHERE id = $1 AND user_id = $2
    `,
    [id, userId]
  );

  return existing.length > 0 ? "already_revoked" : "missing";
}

export async function revokeAllUserSessions(
  userId: number,
  executor: DbExecutor = { query }
): Promise<number> {
  const revoked = await executor.query<{ id: string }>(
    `
      UPDATE user_sessions
      SET revoked_at = NOW()
      WHERE user_id = $1
        AND revoked_at IS NULL
      RETURNING id
    `,
    [userId]
  );

  return revoked.length;
}
