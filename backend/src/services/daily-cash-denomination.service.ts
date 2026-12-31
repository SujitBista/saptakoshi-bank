import { USER_ROLES } from "@saptakoshi/shared";
import { query } from "../config/database";
import type { AuthenticatedUser } from "../middleware/auth.middleware";
import * as branchRepository from "../repositories/branch.repository";
import * as userRepository from "../repositories/user.repository";

export class DailyCashDenominationError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = "DailyCashDenominationError";
  }
}

interface DailyCashDenominationRow {
  id: number;
  branch_id: number;
  teller_id: number;
  denomination_date: Date;
  thousand_count: number;
  five_hundred_count: number;
  one_hundred_count: number;
  fifty_count: number;
  twenty_count: number;
  ten_count: number;
  five_count: number;
  two_count: number;
  one_count: number;
  coin_10_count: number;
  coin_5_count: number;
  coin_2_count: number;
  coin_1_count: number;
  total_amount: string | number;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface DailyCashDenominationDto {
  id: number;
  branchId: number;
  tellerId: number;
  denominationDate: string;
  thousandCount: number;
  fiveHundredCount: number;
  oneHundredCount: number;
  fiftyCount: number;
  twentyCount: number;
  tenCount: number;
  fiveCount: number;
  twoCount: number;
  oneCount: number;
  coin10Count: number;
  coin5Count: number;
  coin2Count: number;
  coin1Count: number;
  totalAmount: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyCashDenominationListItemDto {
  id: number;
  denomination_date: string;
  branch_name: string;
  teller_name: string;
  total_amount: number;
  created_at: string;
}

export interface DailyCashDenominationListResult {
  data: DailyCashDenominationListItemDto[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CreateDailyCashDenominationPayload {
  authenticatedUser: AuthenticatedUser;
  denominationDate?: unknown;
  thousandCount?: unknown;
  fiveHundredCount?: unknown;
  oneHundredCount?: unknown;
  fiftyCount?: unknown;
  twentyCount?: unknown;
  tenCount?: unknown;
  fiveCount?: unknown;
  twoCount?: unknown;
  oneCount?: unknown;
  coin10Count?: unknown;
  coin5Count?: unknown;
  coin2Count?: unknown;
  coin1Count?: unknown;
  notes?: unknown;
  totalAmount?: unknown;
  branchId?: unknown;
  tellerId?: unknown;
  total_amount?: unknown;
  branch_id?: unknown;
  teller_id?: unknown;
}

export interface UpdateDailyCashDenominationPayload
  extends CreateDailyCashDenominationPayload {
  id: number;
}

export const DEFAULT_DAILY_CASH_DENOMINATION_PAGE = 1;
export const DEFAULT_DAILY_CASH_DENOMINATION_PAGE_SIZE = 10;
export const MAX_DAILY_CASH_DENOMINATION_PAGE_SIZE = 100;

const DENOMINATION_VALUES = {
  thousandCount: 1000,
  fiveHundredCount: 500,
  oneHundredCount: 100,
  fiftyCount: 50,
  twentyCount: 20,
  tenCount: 10,
  fiveCount: 5,
  twoCount: 2,
  oneCount: 1,
  coin10Count: 10,
  coin5Count: 5,
  coin2Count: 2,
  coin1Count: 1,
} as const;

type DenominationCountKey = keyof typeof DENOMINATION_VALUES;

interface DailyCashDenominationListRow {
  id: number;
  denomination_date: Date;
  branch_name: string;
  teller_name: string;
  total_amount: string | number;
  created_at: Date;
}

interface NormalizedDailyCashDenominationInput {
  denominationDate: string;
  counts: Record<DenominationCountKey, number>;
  notes: string | null;
  totalAmount: number;
}

function formatDateOnly(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function toDto(row: DailyCashDenominationRow): DailyCashDenominationDto {
  return {
    id: row.id,
    branchId: row.branch_id,
    tellerId: row.teller_id,
    denominationDate: formatDateOnly(row.denomination_date),
    thousandCount: row.thousand_count,
    fiveHundredCount: row.five_hundred_count,
    oneHundredCount: row.one_hundred_count,
    fiftyCount: row.fifty_count,
    twentyCount: row.twenty_count,
    tenCount: row.ten_count,
    fiveCount: row.five_count,
    twoCount: row.two_count,
    oneCount: row.one_count,
    coin10Count: row.coin_10_count,
    coin5Count: row.coin_5_count,
    coin2Count: row.coin_2_count,
    coin1Count: row.coin_1_count,
    totalAmount: Number(row.total_amount),
    notes: row.notes,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function toListItemDto(
  row: DailyCashDenominationListRow
): DailyCashDenominationListItemDto {
  return {
    id: row.id,
    denomination_date: formatDateOnly(row.denomination_date),
    branch_name: row.branch_name,
    teller_name: row.teller_name,
    total_amount: Number(row.total_amount),
    created_at: row.created_at.toISOString(),
  };
}

async function getActiveTeller(
  authenticatedUser: AuthenticatedUser
): Promise<userRepository.UserWithBranchRow> {
  const currentUser = await userRepository.findById(authenticatedUser.id);

  if (!currentUser) {
    throw new DailyCashDenominationError("Unauthorized", 401);
  }

  if (!currentUser.is_active) {
    throw new DailyCashDenominationError("Account is inactive", 403);
  }

  if (currentUser.role !== USER_ROLES.TELLER) {
    throw new DailyCashDenominationError("Only tellers can add denominations", 403);
  }

  if (!currentUser.branch_id) {
    throw new DailyCashDenominationError("Assigned branch is required", 403);
  }

  return currentUser;
}

function parseCount(value: unknown, label: string): number {
  if (value === undefined || value === null || value === "") {
    return 0;
  }

  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value.trim())
        : Number.NaN;

  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new DailyCashDenominationError(`${label} must be an integer greater than or equal to 0`);
  }

  return parsed;
}

function parseDenominationDate(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new DailyCashDenominationError("Denomination date is required");
  }

  const normalized = value.trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    throw new DailyCashDenominationError("Denomination date must be in YYYY-MM-DD format");
  }

  const parsed = new Date(`${normalized}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== normalized) {
    throw new DailyCashDenominationError("Denomination date is invalid");
  }

  return normalized;
}

function parseNotes(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new DailyCashDenominationError("Notes must be a string");
  }

  const normalized = value.trim();
  if (!normalized) {
    return null;
  }

  if (normalized.length > 1000) {
    throw new DailyCashDenominationError("Notes must be 1000 characters or less");
  }

  return normalized;
}

function assertServerOwnedFields(payload: CreateDailyCashDenominationPayload): void {
  if (
    payload.totalAmount !== undefined ||
    payload.total_amount !== undefined ||
    payload.branchId !== undefined ||
    payload.branch_id !== undefined ||
    payload.tellerId !== undefined ||
    payload.teller_id !== undefined
  ) {
    throw new DailyCashDenominationError(
      "branch_id, teller_id, and total_amount are controlled by the server"
    );
  }
}

function calculateTotalAmount(counts: Record<DenominationCountKey, number>): number {
  return Object.entries(DENOMINATION_VALUES).reduce((sum, [key, value]) => {
    return sum + counts[key as DenominationCountKey] * value;
  }, 0);
}

function normalizeDailyCashDenominationInput(
  payload: CreateDailyCashDenominationPayload
): NormalizedDailyCashDenominationInput {
  const denominationDate = parseDenominationDate(payload.denominationDate);
  const counts = {
    thousandCount: parseCount(payload.thousandCount, "1000 count"),
    fiveHundredCount: parseCount(payload.fiveHundredCount, "500 count"),
    oneHundredCount: parseCount(payload.oneHundredCount, "100 count"),
    fiftyCount: parseCount(payload.fiftyCount, "50 count"),
    twentyCount: parseCount(payload.twentyCount, "20 count"),
    tenCount: parseCount(payload.tenCount, "10 count"),
    fiveCount: parseCount(payload.fiveCount, "5 count"),
    twoCount: parseCount(payload.twoCount, "2 count"),
    oneCount: parseCount(payload.oneCount, "1 count"),
    coin10Count: parseCount(payload.coin10Count, "Coin 10 count"),
    coin5Count: parseCount(payload.coin5Count, "Coin 5 count"),
    coin2Count: parseCount(payload.coin2Count, "Coin 2 count"),
    coin1Count: parseCount(payload.coin1Count, "Coin 1 count"),
  };
  const notes = parseNotes(payload.notes);
  const totalAmount = calculateTotalAmount(counts);

  return {
    denominationDate,
    counts,
    notes,
    totalAmount,
  };
}

async function getOwnedDenominationRecord(
  id: number,
  tellerId: number
): Promise<DailyCashDenominationRow> {
  const rows = await query<DailyCashDenominationRow>(
    `SELECT
       id,
       branch_id,
       teller_id,
       denomination_date,
       thousand_count,
       five_hundred_count,
       one_hundred_count,
       fifty_count,
       twenty_count,
       ten_count,
       five_count,
       two_count,
       one_count,
       coin_10_count,
       coin_5_count,
       coin_2_count,
       coin_1_count,
       total_amount,
       notes,
       created_at,
       updated_at
     FROM daily_cash_denominations
     WHERE id = $1 AND teller_id = $2`,
    [id, tellerId]
  );

  const row = rows[0];

  if (!row) {
    throw new DailyCashDenominationError("Denomination record not found", 404);
  }

  return row;
}

export async function createDailyCashDenomination(
  payload: CreateDailyCashDenominationPayload
): Promise<DailyCashDenominationDto> {
  assertServerOwnedFields(payload);

  const currentUser = await getActiveTeller(payload.authenticatedUser);
  const branchId = currentUser.branch_id;

  if (!branchId) {
    throw new DailyCashDenominationError("Assigned branch is required", 403);
  }

  const branch = await branchRepository.findById(branchId);

  if (!branch) {
    throw new DailyCashDenominationError("Branch not found", 404);
  }

  const { denominationDate, counts, notes, totalAmount } =
    normalizeDailyCashDenominationInput(payload);

  const existing = await query<{ id: number }>(
    `SELECT id
     FROM daily_cash_denominations
     WHERE teller_id = $1 AND denomination_date = $2`,
    [currentUser.id, denominationDate]
  );

  if (existing[0]) {
    throw new DailyCashDenominationError(
      "A denomination record already exists for this teller and date",
      409
    );
  }

  try {
    const rows = await query<DailyCashDenominationRow>(
      `INSERT INTO daily_cash_denominations (
         branch_id,
         teller_id,
         denomination_date,
         thousand_count,
         five_hundred_count,
         one_hundred_count,
         fifty_count,
         twenty_count,
         ten_count,
         five_count,
         two_count,
         one_count,
         coin_10_count,
         coin_5_count,
         coin_2_count,
         coin_1_count,
         total_amount,
         notes
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9,
         $10, $11, $12, $13, $14, $15, $16, $17, $18
       )
       RETURNING
         id,
         branch_id,
         teller_id,
         denomination_date,
         thousand_count,
         five_hundred_count,
         one_hundred_count,
         fifty_count,
         twenty_count,
         ten_count,
         five_count,
         two_count,
         one_count,
         coin_10_count,
         coin_5_count,
         coin_2_count,
         coin_1_count,
         total_amount,
         notes,
         created_at,
         updated_at`,
      [
        branch.id,
        currentUser.id,
        denominationDate,
        counts.thousandCount,
        counts.fiveHundredCount,
        counts.oneHundredCount,
        counts.fiftyCount,
        counts.twentyCount,
        counts.tenCount,
        counts.fiveCount,
        counts.twoCount,
        counts.oneCount,
        counts.coin10Count,
        counts.coin5Count,
        counts.coin2Count,
        counts.coin1Count,
        totalAmount,
        notes,
      ]
    );

    return toDto(rows[0]);
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "23505"
    ) {
      throw new DailyCashDenominationError(
        "A denomination record already exists for this teller and date",
        409
      );
    }

    throw error;
  }
}

export async function listDailyCashDenominations(filters: {
  authenticatedUser: AuthenticatedUser;
  page?: number;
  limit?: number;
}): Promise<DailyCashDenominationListResult> {
  const currentUser = await getActiveTeller(filters.authenticatedUser);
  const page = filters.page ?? DEFAULT_DAILY_CASH_DENOMINATION_PAGE;
  const limit = filters.limit ?? DEFAULT_DAILY_CASH_DENOMINATION_PAGE_SIZE;
  const offset = (page - 1) * limit;

  const [countRows, rows] = await Promise.all([
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM daily_cash_denominations d
       WHERE d.teller_id = $1`,
      [currentUser.id]
    ),
    query<DailyCashDenominationListRow>(
      `SELECT
         d.id,
         d.denomination_date,
         b.branch_name,
         u.full_name AS teller_name,
         d.total_amount,
         d.created_at
       FROM daily_cash_denominations d
       INNER JOIN branches b ON b.id = d.branch_id
       INNER JOIN users u ON u.id = d.teller_id
       WHERE d.teller_id = $1
       ORDER BY d.created_at DESC, d.id DESC
       LIMIT $2 OFFSET $3`,
      [currentUser.id, limit, offset]
    ),
  ]);

  const total = Number(countRows[0]?.count ?? 0);

  return {
    data: rows.map(toListItemDto),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

export async function getDailyCashDenominationById(filters: {
  authenticatedUser: AuthenticatedUser;
  id: number;
}): Promise<DailyCashDenominationDto> {
  const currentUser = await getActiveTeller(filters.authenticatedUser);
  const row = await getOwnedDenominationRecord(filters.id, currentUser.id);
  return toDto(row);
}

export async function updateDailyCashDenomination(
  payload: UpdateDailyCashDenominationPayload
): Promise<DailyCashDenominationDto> {
  assertServerOwnedFields(payload);

  const currentUser = await getActiveTeller(payload.authenticatedUser);
  const existingRecord = await getOwnedDenominationRecord(payload.id, currentUser.id);
  const { denominationDate, counts, notes, totalAmount } =
    normalizeDailyCashDenominationInput(payload);

  const duplicateRows = await query<{ id: number }>(
    `SELECT id
     FROM daily_cash_denominations
     WHERE teller_id = $1
       AND denomination_date = $2
       AND id <> $3`,
    [currentUser.id, denominationDate, payload.id]
  );

  if (duplicateRows[0]) {
    throw new DailyCashDenominationError(
      "A denomination record already exists for this teller and date",
      409
    );
  }

  try {
    const rows = await query<DailyCashDenominationRow>(
      `UPDATE daily_cash_denominations
       SET denomination_date = $2,
           thousand_count = $3,
           five_hundred_count = $4,
           one_hundred_count = $5,
           fifty_count = $6,
           twenty_count = $7,
           ten_count = $8,
           five_count = $9,
           two_count = $10,
           one_count = $11,
           coin_10_count = $12,
           coin_5_count = $13,
           coin_2_count = $14,
           coin_1_count = $15,
           total_amount = $16,
           notes = $17,
           updated_at = NOW()
       WHERE id = $1 AND teller_id = $18
       RETURNING
         id,
         branch_id,
         teller_id,
         denomination_date,
         thousand_count,
         five_hundred_count,
         one_hundred_count,
         fifty_count,
         twenty_count,
         ten_count,
         five_count,
         two_count,
         one_count,
         coin_10_count,
         coin_5_count,
         coin_2_count,
         coin_1_count,
         total_amount,
         notes,
         created_at,
         updated_at`,
      [
        payload.id,
        denominationDate,
        counts.thousandCount,
        counts.fiveHundredCount,
        counts.oneHundredCount,
        counts.fiftyCount,
        counts.twentyCount,
        counts.tenCount,
        counts.fiveCount,
        counts.twoCount,
        counts.oneCount,
        counts.coin10Count,
        counts.coin5Count,
        counts.coin2Count,
        counts.coin1Count,
        totalAmount,
        notes,
        currentUser.id,
      ]
    );

    if (!rows[0]) {
      throw new DailyCashDenominationError("Denomination record not found", 404);
    }

    return toDto(rows[0]);
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "23505"
    ) {
      throw new DailyCashDenominationError(
        "A denomination record already exists for this teller and date",
        409
      );
    }

    throw error;
  }
}

export async function deleteDailyCashDenomination(filters: {
  authenticatedUser: AuthenticatedUser;
  id: number;
}): Promise<void> {
  const currentUser = await getActiveTeller(filters.authenticatedUser);
  await getOwnedDenominationRecord(filters.id, currentUser.id);

  await query(
    `DELETE FROM daily_cash_denominations
     WHERE id = $1 AND teller_id = $2`,
    [filters.id, currentUser.id]
  );
}

export const DAILY_CASH_DENOMINATION_REPORT_STATUSES = {
  SUBMITTED: "SUBMITTED",
  NOT_SUBMITTED: "NOT_SUBMITTED",
} as const;

export type DailyCashDenominationReportStatus =
  (typeof DAILY_CASH_DENOMINATION_REPORT_STATUSES)[keyof typeof DAILY_CASH_DENOMINATION_REPORT_STATUSES];

export interface DailyCashDenominationReportItemDto {
  branchId: number;
  branchCode: string;
  branchName: string;
  status: DailyCashDenominationReportStatus;
  denominationId: number | null;
  tellerId: number | null;
  tellerName: string | null;
  submittedAt: string | null;
  totalAmount: number | null;
}

export interface DailyCashDenominationReportSummaryDto {
  branchCount: number;
  submittedBranchCount: number;
  notSubmittedBranchCount: number;
  submissionCount: number;
  totalCashAmount: number;
}

export interface DailyCashDenominationReportResult {
  data: DailyCashDenominationReportItemDto[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  date: string;
  summary: DailyCashDenominationReportSummaryDto;
}

export interface DailyCashDenominationAdminDetailDto extends DailyCashDenominationDto {
  branchCode: string;
  branchName: string;
  tellerName: string;
}

interface DailyCashDenominationReportRow {
  branch_id: number;
  branch_code: string;
  branch_name: string;
  status: DailyCashDenominationReportStatus;
  denomination_id: number | null;
  teller_id: number | null;
  teller_name: string | null;
  submitted_at: Date | null;
  total_amount: string | number | null;
}

interface DailyCashDenominationAdminDetailRow extends DailyCashDenominationRow {
  branch_code: string;
  branch_name: string;
  teller_name: string;
}

interface DailyCashDenominationReportFilters {
  authenticatedUser: AuthenticatedUser;
  date?: unknown;
  branchId?: unknown;
  tellerId?: unknown;
  status?: unknown;
  page?: number;
  limit?: number;
}

function getKathmanduDateString(value: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

function parseOptionalPositiveInt(value: unknown, label: string): number | undefined {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  const parsed = typeof value === "number" ? value : Number(String(value).trim());

  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new DailyCashDenominationError(`${label} is invalid`);
  }

  return parsed;
}

function parseReportStatus(
  value: unknown
): DailyCashDenominationReportStatus | undefined {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new DailyCashDenominationError("Submission status is invalid");
  }

  const normalized = value.trim().toUpperCase();

  if (
    normalized !== DAILY_CASH_DENOMINATION_REPORT_STATUSES.SUBMITTED &&
    normalized !== DAILY_CASH_DENOMINATION_REPORT_STATUSES.NOT_SUBMITTED
  ) {
    throw new DailyCashDenominationError("Submission status is invalid");
  }

  return normalized;
}

function parseReportDate(value: unknown): string {
  if (value === undefined || value === null || value === "") {
    return getKathmanduDateString();
  }

  return parseDenominationDate(value);
}

async function getActiveAdmin(
  authenticatedUser: AuthenticatedUser
): Promise<userRepository.UserWithBranchRow> {
  const currentUser = await userRepository.findById(authenticatedUser.id);

  if (!currentUser) {
    throw new DailyCashDenominationError("Unauthorized", 401);
  }

  if (!currentUser.is_active) {
    throw new DailyCashDenominationError("Account is inactive", 403);
  }

  if (currentUser.role !== USER_ROLES.ADMIN) {
    throw new DailyCashDenominationError("Forbidden", 403);
  }

  return currentUser;
}

function toReportItemDto(
  row: DailyCashDenominationReportRow
): DailyCashDenominationReportItemDto {
  return {
    branchId: row.branch_id,
    branchCode: row.branch_code,
    branchName: row.branch_name,
    status: row.status,
    denominationId: row.denomination_id,
    tellerId: row.teller_id,
    tellerName: row.teller_name,
    submittedAt: row.submitted_at ? row.submitted_at.toISOString() : null,
    totalAmount: row.total_amount === null ? null : Number(row.total_amount),
  };
}

function toAdminDetailDto(
  row: DailyCashDenominationAdminDetailRow
): DailyCashDenominationAdminDetailDto {
  return {
    ...toDto(row),
    branchCode: row.branch_code,
    branchName: row.branch_name,
    tellerName: row.teller_name,
  };
}

function buildReportRowsQuery(filters: {
  date: string;
  branchId?: number;
  tellerId?: number;
  status?: DailyCashDenominationReportStatus;
}): { sql: string; params: unknown[] } {
  const params: unknown[] = [filters.date];
  const branchConditions: string[] = ["b.is_active = TRUE"];

  if (filters.branchId !== undefined) {
    params.push(filters.branchId);
    branchConditions.push(`b.id = $${params.length}`);
  }

  const branchWhere = branchConditions.join(" AND ");
  const includeSubmitted =
    filters.status !== DAILY_CASH_DENOMINATION_REPORT_STATUSES.NOT_SUBMITTED;
  const includeUnsubmitted =
    filters.status !== DAILY_CASH_DENOMINATION_REPORT_STATUSES.SUBMITTED;

  let submittedTellerFilter = "";
  if (includeSubmitted && filters.tellerId !== undefined) {
    params.push(filters.tellerId);
    submittedTellerFilter = `AND d.teller_id = $${params.length}`;
  }

  let unsubmittedCondition = `AND NOT EXISTS (
          SELECT 1
          FROM daily_cash_denominations d
          WHERE d.branch_id = b.id
            AND d.denomination_date = $1
        )`;

  if (includeUnsubmitted && filters.tellerId !== undefined) {
    params.push(filters.tellerId);
    const tellerParam = `$${params.length}`;
    unsubmittedCondition = `AND EXISTS (
            SELECT 1
            FROM users t
            WHERE t.id = ${tellerParam}
              AND t.branch_id = b.id
          )
          AND NOT EXISTS (
            SELECT 1
            FROM daily_cash_denominations teller_submission
            WHERE teller_submission.teller_id = ${tellerParam}
              AND teller_submission.denomination_date = $1
          )`;
  }

  const parts: string[] = [];

  if (includeSubmitted) {
    parts.push(`
      SELECT
        b.id AS branch_id,
        b.branch_code,
        b.branch_name,
        'SUBMITTED'::text AS status,
        d.id AS denomination_id,
        d.teller_id,
        u.full_name AS teller_name,
        d.created_at AS submitted_at,
        d.total_amount
      FROM branches b
      INNER JOIN daily_cash_denominations d
        ON d.branch_id = b.id
       AND d.denomination_date = $1
      INNER JOIN users u ON u.id = d.teller_id
      WHERE ${branchWhere}
        ${submittedTellerFilter}
    `);
  }

  if (includeUnsubmitted) {
    parts.push(`
      SELECT
        b.id AS branch_id,
        b.branch_code,
        b.branch_name,
        'NOT_SUBMITTED'::text AS status,
        NULL::integer AS denomination_id,
        NULL::integer AS teller_id,
        NULL::text AS teller_name,
        NULL::timestamptz AS submitted_at,
        NULL::bigint AS total_amount
      FROM branches b
      WHERE ${branchWhere}
        ${unsubmittedCondition}
    `);
  }

  return {
    sql: parts.join(" UNION ALL "),
    params,
  };
}

export async function listDailyCashDenominationReport(
  filters: DailyCashDenominationReportFilters
): Promise<DailyCashDenominationReportResult> {
  await getActiveAdmin(filters.authenticatedUser);

  const date = parseReportDate(filters.date);
  const branchId = parseOptionalPositiveInt(filters.branchId, "Branch");
  const tellerId = parseOptionalPositiveInt(filters.tellerId, "Teller");
  const status = parseReportStatus(filters.status);
  const page = filters.page ?? DEFAULT_DAILY_CASH_DENOMINATION_PAGE;
  const limit = filters.limit ?? DEFAULT_DAILY_CASH_DENOMINATION_PAGE_SIZE;
  const offset = (page - 1) * limit;

  const reportQuery = buildReportRowsQuery({ date, branchId, tellerId, status });
  const countParams = [...reportQuery.params];
  const listParams = [...reportQuery.params, limit, offset];

  const summaryBranchParams: unknown[] = [];
  let summaryBranchWhere = "WHERE b.is_active = TRUE";
  if (branchId !== undefined) {
    summaryBranchParams.push(branchId);
    summaryBranchWhere += ` AND b.id = $${summaryBranchParams.length}`;
  }

  const summarySubmissionParams: unknown[] = [date];
  let summarySubmissionWhere =
    "WHERE b.is_active = TRUE AND d.denomination_date = $1";
  if (branchId !== undefined) {
    summarySubmissionParams.push(branchId);
    summarySubmissionWhere += ` AND b.id = $${summarySubmissionParams.length}`;
  }

  const [countRows, rows, branchCountRows, submissionSummaryRows] = await Promise.all([
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM (${reportQuery.sql}) report_rows`,
      countParams
    ),
    query<DailyCashDenominationReportRow>(
      `SELECT *
       FROM (${reportQuery.sql}) report_rows
       ORDER BY branch_code ASC, status DESC, teller_name ASC NULLS LAST, denomination_id ASC NULLS LAST
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    ),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM branches b
       ${summaryBranchWhere}`,
      summaryBranchParams
    ),
    query<{
      submitted_branch_count: string;
      submission_count: string;
      total_cash_amount: string | number | null;
    }>(
      `SELECT
         COUNT(DISTINCT d.branch_id)::text AS submitted_branch_count,
         COUNT(*)::text AS submission_count,
         COALESCE(SUM(d.total_amount), 0) AS total_cash_amount
       FROM daily_cash_denominations d
       INNER JOIN branches b ON b.id = d.branch_id
       ${summarySubmissionWhere}`,
      summarySubmissionParams
    ),
  ]);

  const total = Number(countRows[0]?.count ?? 0);
  const branchCount = Number(branchCountRows[0]?.count ?? 0);
  const submittedBranchCount = Number(
    submissionSummaryRows[0]?.submitted_branch_count ?? 0
  );

  return {
    data: rows.map(toReportItemDto),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    date,
    summary: {
      branchCount,
      submittedBranchCount,
      notSubmittedBranchCount: Math.max(branchCount - submittedBranchCount, 0),
      submissionCount: Number(submissionSummaryRows[0]?.submission_count ?? 0),
      totalCashAmount: Number(submissionSummaryRows[0]?.total_cash_amount ?? 0),
    },
  };
}

export async function getDailyCashDenominationReportById(filters: {
  authenticatedUser: AuthenticatedUser;
  id: number;
}): Promise<DailyCashDenominationAdminDetailDto> {
  await getActiveAdmin(filters.authenticatedUser);

  const rows = await query<DailyCashDenominationAdminDetailRow>(
    `SELECT
       d.id,
       d.branch_id,
       d.teller_id,
       d.denomination_date,
       d.thousand_count,
       d.five_hundred_count,
       d.one_hundred_count,
       d.fifty_count,
       d.twenty_count,
       d.ten_count,
       d.five_count,
       d.two_count,
       d.one_count,
       d.coin_10_count,
       d.coin_5_count,
       d.coin_2_count,
       d.coin_1_count,
       d.total_amount,
       d.notes,
       d.created_at,
       d.updated_at,
       b.branch_code,
       b.branch_name,
       u.full_name AS teller_name
     FROM daily_cash_denominations d
     INNER JOIN branches b ON b.id = d.branch_id
     INNER JOIN users u ON u.id = d.teller_id
     WHERE d.id = $1`,
    [filters.id]
  );

  const row = rows[0];

  if (!row) {
    throw new DailyCashDenominationError("Denomination record not found", 404);
  }

  return toAdminDetailDto(row);
}
