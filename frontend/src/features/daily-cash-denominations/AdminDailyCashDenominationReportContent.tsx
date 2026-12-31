"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
import { fetchAllBranches } from "@/features/branches/api";
import type { Branch } from "@/features/branches/types";
import {
  fetchAllTellers,
  fetchDailyCashDenominationReport,
  getKathmanduDateString,
} from "@/features/daily-cash-denominations/api";
import {
  DAILY_CASH_DENOMINATION_PAGE_SIZE_OPTIONS,
  DAILY_CASH_DENOMINATION_REPORT_STATUSES,
  DEFAULT_DAILY_CASH_DENOMINATION_PAGE,
  DEFAULT_DAILY_CASH_DENOMINATION_REPORT_PAGE_SIZE,
  type DailyCashDenominationReportItem,
  type DailyCashDenominationReportStatus,
  type DailyCashDenominationReportSummary,
} from "@/features/daily-cash-denominations/types";
import type { User } from "@/features/users/types";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { getApiErrorMessage } from "@/lib/api-client";

const EMPTY_SUMMARY: DailyCashDenominationReportSummary = {
  branchCount: 0,
  submittedBranchCount: 0,
  notSubmittedBranchCount: 0,
  submissionCount: 0,
  totalCashAmount: 0,
};

const STATUS_FILTER_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: DAILY_CASH_DENOMINATION_REPORT_STATUSES.SUBMITTED, label: "Submitted" },
  {
    value: DAILY_CASH_DENOMINATION_REPORT_STATUSES.NOT_SUBMITTED,
    label: "Not Submitted",
  },
];

function formatAmount(value: number): string {
  return new Intl.NumberFormat("en-NP").format(value);
}

function formatDateTime(value: string): string {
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

function statusLabel(status: DailyCashDenominationReportStatus): string {
  return status === DAILY_CASH_DENOMINATION_REPORT_STATUSES.SUBMITTED
    ? "Submitted"
    : "Not Submitted";
}

function statusVariant(
  status: DailyCashDenominationReportStatus
): "success" | "warning" {
  return status === DAILY_CASH_DENOMINATION_REPORT_STATUSES.SUBMITTED
    ? "success"
    : "warning";
}

function branchLabel(item: DailyCashDenominationReportItem): string {
  return `${item.branchCode} — ${item.branchName}`;
}

export function AdminDailyCashDenominationReportContent() {
  const { user, isReady, handleLogout } = useAdminAuth();
  const today = useMemo(() => getKathmanduDateString(), []);
  const [rows, setRows] = useState<DailyCashDenominationReportItem[]>([]);
  const [summary, setSummary] = useState<DailyCashDenominationReportSummary>(EMPTY_SUMMARY);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [tellers, setTellers] = useState<User[]>([]);
  const [dateFilter, setDateFilter] = useState(today);
  const [branchFilter, setBranchFilter] = useState("");
  const [tellerFilter, setTellerFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    DailyCashDenominationReportStatus | ""
  >("");
  const [page, setPage] = useState(DEFAULT_DAILY_CASH_DENOMINATION_PAGE);
  const [pageSize, setPageSize] = useState<number>(
    DEFAULT_DAILY_CASH_DENOMINATION_REPORT_PAGE_SIZE
  );
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeBranches = useMemo(
    () => branches.filter((branch) => branch.isActive),
    [branches]
  );

  const tellerOptions = useMemo(() => {
    const filtered = branchFilter
      ? tellers.filter((teller) => String(teller.branchId) === branchFilter)
      : tellers;

    return filtered.map((teller) => ({
      value: String(teller.id),
      label: teller.branchName
        ? `${teller.fullName} (${teller.branchName})`
        : teller.fullName,
    }));
  }, [branchFilter, tellers]);

  const loadReport = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const data = await fetchDailyCashDenominationReport({
        date: dateFilter || today,
        branchId: branchFilter ? Number(branchFilter) : undefined,
        tellerId: tellerFilter ? Number(tellerFilter) : undefined,
        status: statusFilter,
        page,
        limit: pageSize,
      });

      setRows(data.data);
      setSummary(data.summary);
      setTotal(data.total);
      setTotalPages(data.totalPages);

      if (data.totalPages > 0 && page > data.totalPages) {
        setPage(data.totalPages);
      }
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to load the daily cash denomination report. Please try again."
        )
      );
    } finally {
      setIsLoading(false);
    }
  }, [branchFilter, dateFilter, page, pageSize, statusFilter, tellerFilter, today]);

  useEffect(() => {
    if (!isReady) return;

    async function loadFilters() {
      try {
        const [branchList, tellerList] = await Promise.all([
          fetchAllBranches(),
          fetchAllTellers(),
        ]);
        setBranches(branchList);
        setTellers(tellerList);
      } catch {
        setBranches([]);
        setTellers([]);
      }
    }

    const timer = window.setTimeout(() => {
      void loadFilters();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [isReady]);

  useEffect(() => {
    if (!isReady) return;

    const timer = window.setTimeout(() => {
      void loadReport();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [isReady, loadReport]);

  function handleClearFilters() {
    setDateFilter(today);
    setBranchFilter("");
    setTellerFilter("");
    setStatusFilter("");
    setPage(DEFAULT_DAILY_CASH_DENOMINATION_PAGE);
  }

  function handleFilterChange(callback: () => void) {
    callback();
    setPage(DEFAULT_DAILY_CASH_DENOMINATION_PAGE);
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
          <h1 className="text-xl font-bold text-brand-blue sm:text-2xl">
            Daily Cash Denomination Report
          </h1>
          <p className="mt-1 text-sm text-brand-black-75">
            Review daily teller cash submissions across active branches. This
            report is read-only.
          </p>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-brand-blue-15 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-blue">
              Active Branches
            </p>
            <p className="mt-2 text-2xl font-bold text-brand-black">
              {summary.branchCount}
            </p>
          </div>
          <div className="rounded-xl border border-brand-green-15 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-green">
              Submitted
            </p>
            <p className="mt-2 text-2xl font-bold text-brand-black">
              {summary.submittedBranchCount}
            </p>
            <p className="mt-1 text-sm text-brand-black-75">
              {summary.submissionCount} teller submission
              {summary.submissionCount === 1 ? "" : "s"}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
              Not Submitted
            </p>
            <p className="mt-2 text-2xl font-bold text-brand-black">
              {summary.notSubmittedBranchCount}
            </p>
          </div>
          <div className="rounded-xl border border-brand-blue-15 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-blue">
              Total Cash
            </p>
            <p className="mt-2 text-2xl font-bold text-brand-black">
              NPR {formatAmount(summary.totalCashAmount)}
            </p>
          </div>
        </div>

        <Card className="mb-6">
          <CardHeader
            title="Filters"
            description="The report defaults to today and includes branches with no submissions."
          />
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[12rem_1fr_1fr_12rem_auto]">
              <Input
                label="Date"
                type="date"
                value={dateFilter}
                onChange={(event) =>
                  handleFilterChange(() => setDateFilter(event.target.value || today))
                }
              />
              <Select
                label="Branch"
                options={[
                  { value: "", label: "All active branches" },
                  ...activeBranches.map((branch) => ({
                    value: String(branch.id),
                    label: `${branch.branchCode} — ${branch.branchName}`,
                  })),
                ]}
                value={branchFilter}
                onChange={(event) =>
                  handleFilterChange(() => {
                    setBranchFilter(event.target.value);
                    setTellerFilter("");
                  })
                }
              />
              <Select
                label="Teller"
                options={[{ value: "", label: "All tellers" }, ...tellerOptions]}
                value={tellerFilter}
                onChange={(event) =>
                  handleFilterChange(() => setTellerFilter(event.target.value))
                }
              />
              <Select
                label="Status"
                options={STATUS_FILTER_OPTIONS}
                value={statusFilter}
                onChange={(event) =>
                  handleFilterChange(() =>
                    setStatusFilter(
                      event.target.value as DailyCashDenominationReportStatus | ""
                    )
                  )
                }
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
            title="Branch Submissions"
            description={
              isLoading
                ? "Loading report"
                : `${total} row${total === 1 ? "" : "s"} for ${dateFilter || today}`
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
            ) : rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-brand-black-15 px-6 py-12 text-center">
                <p className="text-sm font-medium text-brand-black">
                  No report rows found
                </p>
                <p className="mt-1 text-sm text-brand-black-75">
                  Try another date or clear the current filters.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden md:block">
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell>Branch</TableHeaderCell>
                        <TableHeaderCell>Status</TableHeaderCell>
                        <TableHeaderCell>Teller</TableHeaderCell>
                        <TableHeaderCell>Submission Time</TableHeaderCell>
                        <TableHeaderCell className="text-right">
                          Total Cash Amount
                        </TableHeaderCell>
                        <TableHeaderCell>Action</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {rows.map((row) => (
                        <TableRow
                          key={`${row.branchId}-${row.denominationId ?? "none"}-${row.tellerId ?? "none"}`}
                        >
                          <TableCell>{branchLabel(row)}</TableCell>
                          <TableCell>
                            <Badge variant={statusVariant(row.status)}>
                              {statusLabel(row.status)}
                            </Badge>
                          </TableCell>
                          <TableCell>{row.tellerName ?? "—"}</TableCell>
                          <TableCell>
                            {row.submittedAt ? formatDateTime(row.submittedAt) : "—"}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {row.totalAmount === null
                              ? "—"
                              : `NPR ${formatAmount(row.totalAmount)}`}
                          </TableCell>
                          <TableCell>
                            {row.denominationId ? (
                              <Button
                                href={`/admin/daily-cash-denominations/${row.denominationId}`}
                                variant="outline"
                                className="rounded-md px-2 py-1 text-xs font-medium"
                              >
                                View
                              </Button>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <DataListCards className="md:hidden">
                  {rows.map((row) => (
                    <DataListCard
                      key={`${row.branchId}-${row.denominationId ?? "none"}-${row.tellerId ?? "none"}`}
                      title={row.branchName}
                      subtitle={row.branchCode}
                      badge={
                        <Badge variant={statusVariant(row.status)}>
                          {statusLabel(row.status)}
                        </Badge>
                      }
                      actions={
                        row.denominationId ? (
                          <Button
                            href={`/admin/daily-cash-denominations/${row.denominationId}`}
                            variant="outline"
                          >
                            View
                          </Button>
                        ) : null
                      }
                    >
                      <DataListCardField
                        label="Teller"
                        value={row.tellerName ?? "—"}
                      />
                      <DataListCardField
                        label="Submitted"
                        value={
                          row.submittedAt ? formatDateTime(row.submittedAt) : "—"
                        }
                      />
                      <DataListCardField
                        label="Total"
                        value={
                          row.totalAmount === null
                            ? "—"
                            : `NPR ${formatAmount(row.totalAmount)}`
                        }
                      />
                    </DataListCard>
                  ))}
                </DataListCards>

                <Pagination
                  className="mt-6"
                  page={page}
                  totalPages={totalPages}
                  total={total}
                  pageSize={pageSize}
                  itemLabel="rows"
                  pageSizeOptions={DAILY_CASH_DENOMINATION_PAGE_SIZE_OPTIONS}
                  onPageChange={setPage}
                  onPageSizeChange={(value) => {
                    setPageSize(value);
                    setPage(DEFAULT_DAILY_CASH_DENOMINATION_PAGE);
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
