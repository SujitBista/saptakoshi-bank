"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import {
  DataListCard,
  DataListCardField,
  DataListCards,
} from "@/components/ui/DataListCard";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/Table";
import { formatActivityDate, fetchUserActivities } from "@/features/user-activity/api";
import type { UserActivity, UserActivitySummary } from "@/features/user-activity/types";
import {
  ACTIVITY_PAGE_SIZE_OPTIONS,
  DEFAULT_ACTIVITY_PAGE,
  DEFAULT_ACTIVITY_PAGE_SIZE,
  USER_ACTIVITY_ACTIONS,
} from "@/features/user-activity/types";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { getApiErrorMessage } from "@/lib/api-client";

const SEARCH_DEBOUNCE_MS = 300;

const ACTION_LABELS = Object.fromEntries(
  USER_ACTIVITY_ACTIONS.map((action) => [action.value, action.label])
);

const ACTION_BADGE_VARIANTS: Record<
  string,
  "success" | "warning" | "danger" | "neutral" | "info"
> = {
  SIGNED_IN: "info",
  SIGNED_OUT: "neutral",
  UPLOADED_DOCUMENT: "neutral",
  APPROVED_DOCUMENT: "success",
  REJECTED_DOCUMENT: "danger",
  SUBMITTED_CASH: "warning",
  CREATED_USER: "info",
  CHANGED_USER_STATUS: "warning",
  DEACTIVATED_USER: "danger",
  REACTIVATED_USER: "success",
  TRANSFERRED_USER: "info",
  RESET_PASSWORD: "warning",
  REQUESTED_PASSWORD_RESET: "warning",
};

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Admin",
  MAKER: "Maker",
  CHECKER: "Checker",
  TELLER: "Teller",
};

const EMPTY_SUMMARY: UserActivitySummary = {
  today: 0,
  signInsToday: 0,
  documentActionsToday: 0,
};

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

function roleLabel(role: string | null): string {
  if (!role) return "—";
  return ROLE_LABELS[role] ?? role;
}

function branchLabel(activity: UserActivity): string {
  if (activity.branchName && activity.branchCode) {
    return `${activity.branchCode} — ${activity.branchName}`;
  }

  return activity.branchName ?? "Head office";
}

export function AdminUserActivityContent() {
  const { user, isReady, handleLogout } = useAdminAuth();
  const [activities, setActivities] = useState<UserActivity[]>([]);
  const [summary, setSummary] = useState<UserActivitySummary>(EMPTY_SUMMARY);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [page, setPage] = useState(DEFAULT_ACTIVITY_PAGE);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_ACTIVITY_PAGE_SIZE);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadActivities = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const data = await fetchUserActivities({
        search: debouncedSearch,
        action: actionFilter || undefined,
        page,
        limit: pageSize,
      });

      setActivities(data.data);
      setSummary(data.summary);
      setTotal(data.total);
      setTotalPages(data.totalPages);

      if (data.totalPages > 0 && page > data.totalPages) {
        setPage(data.totalPages);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to load user activity. Please try again."));
    } finally {
      setIsLoading(false);
    }
  }, [actionFilter, debouncedSearch, page, pageSize]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const nextSearch = search.trim();

      if (nextSearch !== debouncedSearch) {
        setPage(DEFAULT_ACTIVITY_PAGE);
      }

      setDebouncedSearch(nextSearch);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  useEffect(() => {
    if (!isReady) return;
    void loadActivities();
  }, [isReady, loadActivities]);

  function handleClearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setActionFilter("");
    setPage(DEFAULT_ACTIVITY_PAGE);
  }

  if (!isReady || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-blue-05">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-blue-25 border-t-brand-blue" />
      </div>
    );
  }

  return (
    <AdminLayout userEmail={user.email} userRole={user.role} onLogout={handleLogout}>
      <div className="mx-auto min-w-0 max-w-6xl">
        <div className="mb-8">
          <h1 className="text-xl font-bold text-brand-blue sm:text-2xl">User Activity</h1>
          <p className="mt-1 text-sm text-brand-black-75">
            Recent sign-ins and staff actions across branches
          </p>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-brand-blue-15 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-blue">
              Today
            </p>
            <p className="mt-2 text-2xl font-bold text-brand-black">{summary.today}</p>
            <p className="mt-1 text-sm text-brand-black-75">Actions recorded</p>
          </div>
          <div className="rounded-xl border border-brand-green-15 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-green">
              Sign-ins
            </p>
            <p className="mt-2 text-2xl font-bold text-brand-black">{summary.signInsToday}</p>
            <p className="mt-1 text-sm text-brand-black-75">Staff signed in today</p>
          </div>
          <div className="rounded-xl border border-brand-blue-15 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-blue">
              Documents
            </p>
            <p className="mt-2 text-2xl font-bold text-brand-black">
              {summary.documentActionsToday}
            </p>
            <p className="mt-1 text-sm text-brand-black-75">Uploads and reviews today</p>
          </div>
        </div>

        <Card className="mb-6">
          <CardHeader
            title="Search"
            description="Find activity by staff name, email, description, or IP address"
          />
          <CardContent>
            <div className="grid gap-4 md:grid-cols-[1fr_16rem_auto]">
              <Input
                label="Search"
                placeholder="Name, email, description, or IP"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <Select
                label="Action"
                options={[
                  { value: "", label: "All actions" },
                  ...USER_ACTIVITY_ACTIONS.map((action) => ({
                    value: action.value,
                    label: action.label,
                  })),
                ]}
                value={actionFilter}
                onChange={(event) => {
                  setActionFilter(event.target.value);
                  setPage(DEFAULT_ACTIVITY_PAGE);
                }}
              />
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleClearFilters}
                >
                  Clear
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Activity"
            description={
              isLoading
                ? "Loading activity"
                : `${total} action${total === 1 ? "" : "s"}`
            }
          />
          <CardContent>
            {error ? (
              <div
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                role="alert"
              >
                {error}
              </div>
            ) : null}

            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-blue-25 border-t-brand-blue" />
              </div>
            ) : activities.length === 0 ? (
              <div className="rounded-xl border border-dashed border-brand-black-15 px-6 py-12 text-center">
                <p className="text-sm font-medium text-brand-black">No activity found</p>
                <p className="mt-1 text-sm text-brand-black-75">
                  Sign-ins, document reviews, and other staff actions will appear here.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden md:block">
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell>When</TableHeaderCell>
                        <TableHeaderCell>Staff</TableHeaderCell>
                        <TableHeaderCell>IP address</TableHeaderCell>
                        <TableHeaderCell>Action</TableHeaderCell>
                        <TableHeaderCell>Details</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {activities.map((activity) => (
                        <TableRow key={activity.id}>
                          <TableCell className="whitespace-nowrap">
                            {formatActivityDate(activity.createdAt)}
                          </TableCell>
                          <TableCell>
                            <p className="font-medium text-brand-black">
                              {activity.fullName ?? "Former staff"}
                            </p>
                            <p className="text-xs text-brand-black-50">
                              {roleLabel(activity.role)} · {branchLabel(activity)}
                            </p>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {activity.ipAddress ?? "—"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={ACTION_BADGE_VARIANTS[activity.action] ?? "neutral"}
                            >
                              {actionLabel(activity.action)}
                            </Badge>
                          </TableCell>
                          <TableCell className="!whitespace-normal">
                            {activity.description}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <DataListCards className="md:hidden">
                  {activities.map((activity) => (
                    <DataListCard
                      key={activity.id}
                      title={activity.fullName ?? "Former staff"}
                      subtitle={formatActivityDate(activity.createdAt)}
                      badge={
                        <Badge
                          variant={ACTION_BADGE_VARIANTS[activity.action] ?? "neutral"}
                        >
                          {actionLabel(activity.action)}
                        </Badge>
                      }
                    >
                      <DataListCardField label="Role" value={roleLabel(activity.role)} />
                      <DataListCardField label="Branch" value={branchLabel(activity)} />
                      <DataListCardField
                        label="IP address"
                        value={activity.ipAddress ?? "—"}
                      />
                      <DataListCardField label="Details" value={activity.description} />
                    </DataListCard>
                  ))}
                </DataListCards>

                <Pagination
                  className="mt-6"
                  page={page}
                  totalPages={totalPages}
                  total={total}
                  pageSize={pageSize}
                  itemLabel="actions"
                  pageSizeOptions={ACTIVITY_PAGE_SIZE_OPTIONS}
                  onPageChange={setPage}
                  onPageSizeChange={(value) => {
                    setPageSize(value);
                    setPage(DEFAULT_ACTIVITY_PAGE);
                  }}
                />
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
