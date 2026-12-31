import type { DbExecutor } from "../config/database";
import { query } from "../config/database";

export interface PasswordResetTokenRow {
  id: number;
  user_id: number;
  token_hash: string;
  expires_at: Date;
  used_at: Date | null;
  created_at: Date;
}

export interface PasswordResetTokenWithUserRow extends PasswordResetTokenRow {
  username: string;
  email: string;
  role: string;
  is_active: boolean;
  password_hash: string;
  full_name: string;
}

export async function insertPasswordResetToken(input: {
  userId: number;
  tokenHash: string;
  expiresAt: Date;
}): Promise<void> {
  await query(
    `
      INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
      VALUES ($1, $2, $3)
    `,
    [input.userId, input.tokenHash, input.expiresAt]
  );
}

export async function countRecentPasswordResetTokens(
  userId: number,
  since: Date
): Promise<number> {
  const rows = await query<{ count: string }>(
    `
      SELECT COUNT(*)::text AS count
      FROM password_reset_tokens
      WHERE user_id = $1
        AND created_at >= $2
    `,
    [userId, since]
  );

  return Number(rows[0]?.count ?? 0);
}

export async function findValidPasswordResetTokenByHash(
  tokenHash: string
): Promise<PasswordResetTokenWithUserRow | null> {
  const rows = await query<PasswordResetTokenWithUserRow>(
    `
      SELECT
        t.id,
        t.user_id,
        t.token_hash,
        t.expires_at,
        t.used_at,
        t.created_at,
        u.username,
        u.email,
        u.role,
        u.is_active,
        u.password_hash,
        u.full_name
      FROM password_reset_tokens t
      INNER JOIN users u ON u.id = t.user_id
      WHERE t.token_hash = $1
        AND t.used_at IS NULL
        AND t.expires_at > NOW()
    `,
    [tokenHash]
  );

  return rows[0] ?? null;
}

export async function markPasswordResetTokenUsed(
  id: number,
  executor: DbExecutor = { query }
): Promise<boolean> {
  const rows = await executor.query<{ id: number }>(
    `
      UPDATE password_reset_tokens
      SET used_at = NOW()
      WHERE id = $1
        AND used_at IS NULL
        AND expires_at > NOW()
      RETURNING id
    `,
    [id]
  );

  return rows.length > 0;
}

export async function invalidatePasswordResetTokensForUser(
  userId: number,
  executor: DbExecutor = { query }
): Promise<void> {
  await executor.query(
    `
      UPDATE password_reset_tokens
      SET used_at = NOW()
      WHERE user_id = $1
        AND used_at IS NULL
    `,
    [userId]
  );
}
