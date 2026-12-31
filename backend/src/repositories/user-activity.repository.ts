import { query } from "../config/database";

export const USER_ACTIVITY_ACTIONS = [
  "SIGNED_IN",
  "SIGNED_OUT",
  "UPLOADED_DOCUMENT",
  "APPROVED_DOCUMENT",
  "REJECTED_DOCUMENT",
  "SUBMITTED_CASH",
  "CREATED_USER",
  "UPDATED_USER",
  "CHANGED_USER_STATUS",
  "DEACTIVATED_USER",
  "REACTIVATED_USER",
  "TRANSFERRED_USER",
  "RESET_PASSWORD",
  "REQUESTED_PASSWORD_RESET",
] as const;

export type UserActivityAction = (typeof USER_ACTIVITY_ACTIONS)[number];

export interface UserActivityRow {
  id: number;
  user_id: number | null;
  full_name: string | null;
  email: string | null;
  role: string | null;
  branch_code: string | null;
  branch_name: string | null;
  action: string;
  description: string;
  ip_address: string | null;
  created_at: Date;
}

export interface UserActivitySummaryRow {
  today: string;
  sign_ins_today: string;
  document_actions_today: string;
}

export interface UserActivityFilters {
  search?: string;
  action?: UserActivityAction;
}

export interface UserActivityPagination {
  page: number;
  limit: number;
}

interface FilterClause {
  whereClause: string;
  params: Array<string | number>;
}

const ACTIVITY_SELECT = `
  a.id,
  a.user_id,
  u.full_name,
  u.email,
  u.role,
  b.branch_code,
  b.branch_name,
  a.action,
  a.description,
  a.ip_address,
  a.created_at
`;

function buildFilterClause(filters: UserActivityFilters): FilterClause {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filters.search?.trim()) {
    params.push(`%${filters.search.trim()}%`);
    const placeholder = `$${params.length}`;
    conditions.push(
      `(u.full_name ILIKE ${placeholder} OR u.email ILIKE ${placeholder} OR a.description ILIKE ${placeholder} OR a.ip_address ILIKE ${placeholder})`
    );
  }

  if (filters.action) {
    params.push(filters.action);
    conditions.push(`a.action = $${params.length}`);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "",
    params,
  };
}

export async function insertUserActivity(input: {
  userId: number;
  action: UserActivityAction;
  description: string;
  ipAddress: string | null;
}): Promise<void> {
  await query(
    `
      INSERT INTO user_activities (user_id, action, description, ip_address)
      VALUES ($1, $2, $3, $4)
    `,
    [input.userId, input.action, input.description, input.ipAddress]
  );
}

export async function findUserActivities(
  filters: UserActivityFilters,
  pagination: UserActivityPagination
): Promise<UserActivityRow[]> {
  const { whereClause, params } = buildFilterClause(filters);
  const limitPlaceholder = `$${params.length + 1}`;
  const offsetPlaceholder = `$${params.length + 2}`;
  const offset = (pagination.page - 1) * pagination.limit;

  return query<UserActivityRow>(
    `
      SELECT ${ACTIVITY_SELECT}
      FROM user_activities a
      LEFT JOIN users u ON u.id = a.user_id
      LEFT JOIN branches b ON b.id = u.branch_id
      ${whereClause}
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT ${limitPlaceholder}
      OFFSET ${offsetPlaceholder}
    `,
    [...params, pagination.limit, offset]
  );
}

export async function countUserActivities(
  filters: UserActivityFilters
): Promise<number> {
  const { whereClause, params } = buildFilterClause(filters);
  const rows = await query<{ count: string }>(
    `
      SELECT COUNT(*)::text AS count
      FROM user_activities a
      LEFT JOIN users u ON u.id = a.user_id
      ${whereClause}
    `,
    params
  );

  return Number(rows[0]?.count ?? 0);
}

export async function getUserActivitySummary(): Promise<UserActivitySummaryRow> {
  const rows = await query<UserActivitySummaryRow>(`
    SELECT
      COUNT(*) FILTER (
        WHERE created_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kathmandu')
          AT TIME ZONE 'Asia/Kathmandu'
      )::text AS today,
      COUNT(*) FILTER (
        WHERE action = 'SIGNED_IN'
          AND created_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kathmandu')
            AT TIME ZONE 'Asia/Kathmandu'
      )::text AS sign_ins_today,
      COUNT(*) FILTER (
        WHERE action IN ('UPLOADED_DOCUMENT', 'APPROVED_DOCUMENT', 'REJECTED_DOCUMENT')
          AND created_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kathmandu')
            AT TIME ZONE 'Asia/Kathmandu'
      )::text AS document_actions_today
    FROM user_activities
  `);

  return (
    rows[0] ?? {
      today: "0",
      sign_ins_today: "0",
      document_actions_today: "0",
    }
  );
}
