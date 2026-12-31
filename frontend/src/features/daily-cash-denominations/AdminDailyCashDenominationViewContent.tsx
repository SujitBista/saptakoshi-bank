"use client";

import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { fetchDailyCashDenominationReportById } from "@/features/daily-cash-denominations/api";
import { DailyCashDenominationBreakdown } from "@/features/daily-cash-denominations/DailyCashDenominationBreakdown";
import type { DailyCashDenominationAdminDetail } from "@/features/daily-cash-denominations/types";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { getApiErrorMessage } from "@/lib/api-client";

function formatDateOnly(dateString: string): string {
  const [year, month, day] = dateString.split("-");
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const monthIndex = Number(month) - 1;

  if (!year || !month || !day || monthIndex < 0 || monthIndex > 11) {
    return dateString;
  }

  return `${day} ${monthNames[monthIndex]} ${year}`;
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

export function AdminDailyCashDenominationViewContent({ id }: { id: number }) {
  const { user, isReady, handleLogout } = useAdminAuth();
  const [denomination, setDenomination] =
    useState<DailyCashDenominationAdminDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isReady) {
      return;
    }

    async function loadDenomination() {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetchDailyCashDenominationReportById(id);
        setDenomination(response);
      } catch (err) {
        setError(
          getApiErrorMessage(
            err,
            "Unable to load the denomination breakdown. Please try again."
          )
        );
      } finally {
        setIsLoading(false);
      }
    }

    const timer = window.setTimeout(() => {
      void loadDenomination();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [id, isReady]);

  if (!isReady || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-blue-05">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-blue-25 border-t-brand-blue" />
      </div>
    );
  }

  return (
    <AdminLayout userEmail={user.email} userRole={user.role} onLogout={handleLogout}>
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-brand-blue sm:text-2xl">
              Denomination Breakdown
            </h1>
            <p className="mt-1 text-sm text-brand-black-75">
              Read-only view of a teller cash submission.
            </p>
          </div>
          <Button href="/admin/daily-cash-denominations" variant="outline">
            Back to Report
          </Button>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-blue-25 border-t-brand-blue" />
          </div>
        ) : error ? (
          <div
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            {error}
          </div>
        ) : denomination ? (
          <Card>
            <CardHeader
              title={`${denomination.branchCode} — ${denomination.branchName}`}
              description={`${denomination.tellerName} · ${formatDateOnly(denomination.denominationDate)}`}
            />
            <CardContent className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-black-50">
                    Teller
                  </p>
                  <p className="mt-1 text-sm font-medium text-brand-black">
                    {denomination.tellerName}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-black-50">
                    Submission Time
                  </p>
                  <p className="mt-1 text-sm font-medium text-brand-black">
                    {formatDateTime(denomination.createdAt)}
                  </p>
                </div>
              </div>

              <DailyCashDenominationBreakdown denomination={denomination} />

              {denomination.notes ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-black-50">
                    Notes
                  </p>
                  <p className="mt-1 text-sm text-brand-black">{denomination.notes}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </AdminLayout>
  );
}
