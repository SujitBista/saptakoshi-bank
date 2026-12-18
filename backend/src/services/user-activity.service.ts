import { normalizeIpAddress } from "../http/client-ip";
import {
  USER_ACTIVITY_ACTIONS,
  type UserActivityAction,
  countUserActivities,
  findUserActivities,
  getUserActivitySummary,
  insertUserActivity,
} from "../repositories/user-activity.repository";

export { USER_ACTIVITY_ACTIONS };
export type { UserActivityAction };

export const DEFAULT_ACTIVITY_PAGE = 1;
export const DEFAULT_ACTIVITY_PAGE_SIZE = 10;
export const MAX_ACTIVITY_PAGE_SIZE = 50;

export interface RecordUserActivityInput {
  userId: number;
  action: UserActivityAction;
  description: string;
  ipAddress?: string | null;
}

export interface UserActivityDto {
  id: number;
  userId: number | null;
  fullName: string | null;
  email: string | null;
  role: string | null;
  branchCode: string | null;
  branchName: string | null;
  action: string;
  description: string;
  ipAddress: string | null;
  createdAt: string;
}

export interface UserActivityListResult {
  data: UserActivityDto[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  summary: {
    today: number;
    signInsToday: number;
    documentActionsToday: number;
  };
}

export function isUserActivityAction(value: string): value is UserActivityAction {
  return (USER_ACTIVITY_ACTIONS as readonly string[]).includes(value);
}

export async function recordUserActivity(
  input: RecordUserActivityInput
): Promise<void> {
  const description = input.description.trim();

  if (!Number.isInteger(input.userId) || input.userId <= 0 || !description) {
    return;
  }

  try {
    await insertUserActivity({
      userId: input.userId,
      action: input.action,
      description,
      ipAddress: normalizeIpAddress(input.ipAddress),
    });
  } catch (error) {
    console.error("Unable to record user activity:", error);
  }
}

export async function listUserActivities(filters: {
  search?: string;
  action?: string;
  page: number;
  limit: number;
}): Promise<UserActivityListResult> {
  const action =
    filters.action && isUserActivityAction(filters.action)
      ? filters.action
      : undefined;
  const queryFilters = {
    search: filters.search,
    action,
  };
  const pagination = {
    page: filters.page,
    limit: filters.limit,
  };

  const [rows, total, summary] = await Promise.all([
    findUserActivities(queryFilters, pagination),
    countUserActivities(queryFilters),
    getUserActivitySummary(),
  ]);

  return {
    data: rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      fullName: row.full_name,
      email: row.email,
      role: row.role,
      branchCode: row.branch_code,
      branchName: row.branch_name,
      action: row.action,
      description: row.description,
      ipAddress: row.ip_address,
      createdAt: row.created_at.toISOString(),
    })),
    page: filters.page,
    limit: filters.limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / filters.limit),
    summary: {
      today: Number(summary.today),
      signInsToday: Number(summary.sign_ins_today),
      documentActionsToday: Number(summary.document_actions_today),
    },
  };
}
