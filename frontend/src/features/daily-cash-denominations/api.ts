import { apiClient } from "@/lib/api-client";
import { getToken } from "@/lib/auth";
import type {
  DailyCashDenomination,
  DailyCashDenominationAdminDetail,
  DailyCashDenominationDetails,
  DailyCashDenominationFormValues,
  DailyCashDenominationListResponse,
  DailyCashDenominationReportFilters,
  DailyCashDenominationReportResponse,
  DailyCashDenominationSearchFilters,
} from "@/features/daily-cash-denominations/types";
import { fetchUsers } from "@/features/users/api";
import type { User } from "@/features/users/types";

interface DailyCashDenominationResponse {
  denomination: DailyCashDenomination;
}

function buildSearchParams(filters: DailyCashDenominationSearchFilters): string {
  const params = new URLSearchParams();

  if (filters.page !== undefined) {
    params.set("page", String(filters.page));
  }

  if (filters.limit !== undefined) {
    params.set("limit", String(filters.limit));
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

function toCount(value: string): number {
  const normalized = value.trim();
  return normalized ? Number(normalized) : 0;
}

export async function createDailyCashDenomination(
  values: DailyCashDenominationFormValues
): Promise<DailyCashDenomination> {
  const response = await apiClient<DailyCashDenominationResponse>(
    "/api/daily-cash-denominations",
    {
      method: "POST",
      token: getToken(),
      body: {
        denominationDate: values.denominationDate,
        thousandCount: toCount(values.thousandCount),
        fiveHundredCount: toCount(values.fiveHundredCount),
        oneHundredCount: toCount(values.oneHundredCount),
        fiftyCount: toCount(values.fiftyCount),
        twentyCount: toCount(values.twentyCount),
        tenCount: toCount(values.tenCount),
        fiveCount: toCount(values.fiveCount),
        twoCount: toCount(values.twoCount),
        oneCount: toCount(values.oneCount),
        coin10Count: toCount(values.coin10Count),
        coin5Count: toCount(values.coin5Count),
        coin2Count: toCount(values.coin2Count),
        coin1Count: toCount(values.coin1Count),
        notes: values.notes.trim() || undefined,
      },
    }
  );

  return response.denomination;
}

export async function fetchDailyCashDenominationById(
  id: number
): Promise<DailyCashDenominationDetails> {
  const response = await apiClient<DailyCashDenominationResponse>(
    `/api/daily-cash-denominations/${id}`,
    { token: getToken() }
  );

  return response.denomination;
}

export async function updateDailyCashDenomination(
  id: number,
  values: DailyCashDenominationFormValues
): Promise<DailyCashDenomination> {
  const response = await apiClient<DailyCashDenominationResponse>(
    `/api/daily-cash-denominations/${id}`,
    {
      method: "PUT",
      token: getToken(),
      body: {
        denominationDate: values.denominationDate,
        thousandCount: toCount(values.thousandCount),
        fiveHundredCount: toCount(values.fiveHundredCount),
        oneHundredCount: toCount(values.oneHundredCount),
        fiftyCount: toCount(values.fiftyCount),
        twentyCount: toCount(values.twentyCount),
        tenCount: toCount(values.tenCount),
        fiveCount: toCount(values.fiveCount),
        twoCount: toCount(values.twoCount),
        oneCount: toCount(values.oneCount),
        coin10Count: toCount(values.coin10Count),
        coin5Count: toCount(values.coin5Count),
        coin2Count: toCount(values.coin2Count),
        coin1Count: toCount(values.coin1Count),
        notes: values.notes.trim() || undefined,
      },
    }
  );

  return response.denomination;
}

export async function deleteDailyCashDenomination(id: number): Promise<void> {
  await apiClient<void>(`/api/daily-cash-denominations/${id}`, {
    method: "DELETE",
    token: getToken(),
  });
}

export async function fetchDailyCashDenominations(
  filters: DailyCashDenominationSearchFilters = {}
): Promise<DailyCashDenominationListResponse> {
  return apiClient<DailyCashDenominationListResponse>(
    `/api/daily-cash-denominations${buildSearchParams(filters)}`,
    { token: getToken() }
  );
}

function buildReportSearchParams(
  filters: DailyCashDenominationReportFilters
): string {
  const params = new URLSearchParams();

  if (filters.date?.trim()) {
    params.set("date", filters.date.trim());
  }

  if (filters.branchId !== undefined) {
    params.set("branchId", String(filters.branchId));
  }

  if (filters.tellerId !== undefined) {
    params.set("tellerId", String(filters.tellerId));
  }

  if (filters.status) {
    params.set("status", filters.status);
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

export async function fetchDailyCashDenominationReport(
  filters: DailyCashDenominationReportFilters = {}
): Promise<DailyCashDenominationReportResponse> {
  return apiClient<DailyCashDenominationReportResponse>(
    `/api/admin/daily-cash-denominations${buildReportSearchParams(filters)}`,
    { token: getToken() }
  );
}

export async function fetchDailyCashDenominationReportById(
  id: number
): Promise<DailyCashDenominationAdminDetail> {
  const response = await apiClient<{ denomination: DailyCashDenominationAdminDetail }>(
    `/api/admin/daily-cash-denominations/${id}`,
    { token: getToken() }
  );

  return response.denomination;
}

export async function fetchAllTellers(branchId?: number): Promise<User[]> {
  const pageSize = 100;
  const firstPage = await fetchUsers({
    role: "TELLER",
    branchId,
    page: 1,
    limit: pageSize,
  });
  const tellers = [...firstPage.data];

  if (firstPage.totalPages <= 1) {
    return tellers;
  }

  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.totalPages - 1 }, (_, index) =>
      fetchUsers({
        role: "TELLER",
        branchId,
        page: index + 2,
        limit: pageSize,
      }).then((response) => response.data)
    )
  );

  for (const pageTellers of remainingPages) {
    tellers.push(...pageTellers);
  }

  return tellers;
}

export function getKathmanduDateString(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
