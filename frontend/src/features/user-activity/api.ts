import { apiClient } from "@/lib/api-client";
import { getToken } from "@/lib/auth";
import type {
  UserActivityFilters,
  UserActivityListResponse,
} from "@/features/user-activity/types";

function buildSearchParams(filters: UserActivityFilters): string {
  const params = new URLSearchParams();

  if (filters.search?.trim()) {
    params.set("search", filters.search.trim());
  }

  if (filters.action?.trim()) {
    params.set("action", filters.action.trim());
  }

  if (filters.page !== undefined) {
    params.set("page", String(filters.page));
  }

  if (filters.limit !== undefined) {
    params.set("limit", String(filters.limit));
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

export async function fetchUserActivities(
  filters: UserActivityFilters = {}
): Promise<UserActivityListResponse> {
  return apiClient<UserActivityListResponse>(
    `/api/admin/user-activities${buildSearchParams(filters)}`,
    { token: getToken() }
  );
}

export function formatActivityDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kathmandu",
  }).format(new Date(value));
}
