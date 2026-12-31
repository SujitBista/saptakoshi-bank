import type { Request, Response } from "express";
import {
  DEFAULT_DAILY_CASH_DENOMINATION_PAGE,
  DEFAULT_DAILY_CASH_DENOMINATION_PAGE_SIZE,
  DailyCashDenominationError,
  getDailyCashDenominationReportById,
  listDailyCashDenominationReport,
  MAX_DAILY_CASH_DENOMINATION_PAGE_SIZE,
} from "../services/daily-cash-denomination.service";

function parsePositiveInt(
  value: unknown,
  fallback: number,
  max?: number
): number {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }

  if (max !== undefined) {
    return Math.min(parsed, max);
  }

  return parsed;
}

function parseId(value: string | string[] | undefined): number | null {
  const normalized = Array.isArray(value) ? value[0] : value;
  const parsed = Number(normalized);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function handleDailyCashDenominationError(error: unknown, res: Response): void {
  if (error instanceof DailyCashDenominationError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }

  console.error("Daily cash denomination report failed:", error);
  res.status(500).json({ error: "Daily cash denomination report failed" });
}

export async function getDailyCashDenominationReport(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const result = await listDailyCashDenominationReport({
      authenticatedUser: req.user,
      date: req.query.date,
      branchId: req.query.branchId ?? req.query.branch_id,
      tellerId: req.query.tellerId ?? req.query.teller_id,
      status: req.query.status,
      page: parsePositiveInt(req.query.page, DEFAULT_DAILY_CASH_DENOMINATION_PAGE),
      limit: parsePositiveInt(
        req.query.limit,
        DEFAULT_DAILY_CASH_DENOMINATION_PAGE_SIZE,
        MAX_DAILY_CASH_DENOMINATION_PAGE_SIZE
      ),
    });

    res.json(result);
  } catch (error) {
    handleDailyCashDenominationError(error, res);
  }
}

export async function getDailyCashDenominationReportDetail(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Invalid denomination id" });
    return;
  }

  try {
    const denomination = await getDailyCashDenominationReportById({
      authenticatedUser: req.user,
      id,
    });

    res.json({ denomination });
  } catch (error) {
    handleDailyCashDenominationError(error, res);
  }
}
