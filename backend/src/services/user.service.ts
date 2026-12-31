import { USER_ROLES, getPasswordPolicyError, normalizeUserRole } from "@saptakoshi/shared";
import { comparePassword, hashPassword } from "../auth/password";
import { withTransaction } from "../config/database";
import * as branchRepository from "../repositories/branch.repository";
import * as employeeBranchHistoryRepository from "../repositories/employee-branch-history.repository";
import type { AuthenticatedUser } from "../middleware/auth.middleware";
import type { UserWithBranchRow } from "../repositories/user.repository";
import * as userRepository from "../repositories/user.repository";
import * as userSessionRepository from "../repositories/user-session.repository";

export class UserError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = "UserError";
  }
}

export interface UserDto {
  id: number;
  fullName: string;
  username: string;
  email: string;
  role: string;
  branchId: number | null;
  branchCode: string | null;
  branchName: string | null;
  isActive: boolean;
  mustResetPassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserPayload {
  fullName?: string;
  username?: string;
  email?: string;
  password?: string;
  branchId?: number | null;
  role?: string;
  isActive?: boolean;
}

export interface UpdateUserPayload {
  fullName?: string;
  username?: string;
  email?: string;
  branchId?: number | null;
  role?: string;
  isActive?: boolean;
}

export interface ResetPasswordPayload {
  password?: string;
}

export interface ChangeOwnPasswordPayload {
  currentPassword?: string;
  newPassword?: string;
}

export interface TransferUserBranchPayload {
  branchId?: number;
  remarks?: string;
}

export const USER_DEACTIVATION_REASONS = [
  "RESIGNATION",
  "RETIREMENT",
  "TERMINATION",
  "SUSPENSION",
  "OTHER",
] as const;

export type UserDeactivationReason = (typeof USER_DEACTIVATION_REASONS)[number];

export const USER_DEACTIVATION_REASON_LABELS: Record<
  UserDeactivationReason,
  string
> = {
  RESIGNATION: "Resignation",
  RETIREMENT: "Retirement",
  TERMINATION: "Termination",
  SUSPENSION: "Suspension",
  OTHER: "Other",
};

export interface DeactivateUserPayload {
  reason?: string;
  remarks?: string;
}

export interface ReactivateUserPayload {
  remarks?: string;
}

export interface DeactivateUserResult {
  user: UserDto;
  reason: UserDeactivationReason;
  remarks: string | null;
}

export interface ReactivateUserResult {
  user: UserDto;
  remarks: string | null;
}

export const DEFAULT_USER_PAGE = 1;
export const DEFAULT_USER_PAGE_SIZE = 10;
export const MAX_USER_PAGE_SIZE = 100;

export interface UserListResult {
  data: UserDto[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toUserDto(row: UserWithBranchRow): UserDto {
  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    email: row.email,
    role: row.role,
    branchId: row.branch_id,
    branchCode: row.branch_code,
    branchName: row.branch_name,
    isActive: row.is_active,
    mustResetPassword: row.must_reset_password,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function normalizeRole(role: string): string {
  return role.trim().toUpperCase();
}

function validateRole(role: string): string {
  const normalized = normalizeUserRole(normalizeRole(role));
  const allowedRoles = new Set<string>(Object.values(USER_ROLES));

  if (!allowedRoles.has(normalized)) {
    throw new UserError("Role must be ADMIN, MAKER, CHECKER, or TELLER");
  }

  return normalized;
}

function validateEmail(email: string): string {
  const normalized = email.trim().toLowerCase();

  if (!normalized) {
    throw new UserError("Email is required");
  }

  if (!EMAIL_PATTERN.test(normalized)) {
    throw new UserError("Enter a valid email address");
  }

  return normalized;
}

async function ensureUniqueEmail(
  email: string,
  excludeId?: number
): Promise<void> {
  const existing = await userRepository.findByEmail(email, excludeId);

  if (existing) {
    throw new UserError("Email must be unique", 409);
  }
}

async function validateBranchForRole(
  role: string,
  branchId: number | null | undefined
): Promise<number | null> {
  if (
    role === USER_ROLES.MAKER ||
    role === USER_ROLES.CHECKER ||
    role === USER_ROLES.TELLER
  ) {
    if (branchId === undefined || branchId === null) {
      throw new UserError(`Branch is required for ${role} role`);
    }

    const branch = await branchRepository.findById(branchId);
    if (!branch) {
      throw new UserError("Branch not found", 404);
    }

    return branchId;
  }

  if (branchId === undefined || branchId === null) {
    return null;
  }

  const branch = await branchRepository.findById(branchId);
  if (!branch) {
    throw new UserError("Branch not found", 404);
  }

  return branchId;
}

function requireEnteredPassword(
  password: string | undefined,
  fieldLabel: string
): string {
  const value = password?.trim() ?? "";

  if (!value) {
    throw new UserError(`${fieldLabel} is required`);
  }

  return value;
}

function validateNewPassword(
  password: string | undefined,
  fieldLabel: string,
  identity?: { username?: string; email?: string }
): string {
  const value = password?.trim() ?? "";
  const message = getPasswordPolicyError(value, {
    label: fieldLabel,
    username: identity?.username,
    email: identity?.email,
  });

  if (message) {
    throw new UserError(message);
  }

  return value;
}

function parseStatusFilter(status?: string): boolean | undefined {
  if (!status?.trim()) {
    return undefined;
  }

  const normalized = status.trim().toLowerCase();

  if (normalized === "active") {
    return true;
  }

  if (normalized === "inactive") {
    return false;
  }

  throw new UserError("Status must be active or inactive");
}

export async function listUsers(filters: {
  search?: string;
  branchId?: number;
  role?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<UserListResult> {
  const page = filters.page ?? DEFAULT_USER_PAGE;
  const limit = filters.limit ?? DEFAULT_USER_PAGE_SIZE;
  const isActive = parseStatusFilter(filters.status);
  const role = filters.role?.trim()
    ? validateRole(filters.role)
    : undefined;

  const repositoryFilters = {
    search: filters.search,
    branchId: filters.branchId,
    role,
    isActive,
  };

  const [total, rows] = await Promise.all([
    userRepository.countAll(repositoryFilters),
    userRepository.findAll(repositoryFilters, { page, limit }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    data: rows.map(toUserDto),
    page,
    limit,
    total,
    totalPages,
  };
}

export async function getUserById(id: number): Promise<UserDto> {
  const row = await userRepository.findById(id);

  if (!row) {
    throw new UserError("User not found", 404);
  }

  return toUserDto(row);
}

export async function createUser(payload: CreateUserPayload): Promise<UserDto> {
  const fullName = payload.fullName?.trim();
  const username = payload.username?.trim();

  if (!fullName) {
    throw new UserError("Full name is required");
  }

  if (!username) {
    throw new UserError("Username is required");
  }

  const email = validateEmail(payload.email ?? "");
  await ensureUniqueEmail(email);

  const role = validateRole(payload.role ?? USER_ROLES.MAKER);
  const branchId = await validateBranchForRole(role, payload.branchId ?? null);
  const password = validateNewPassword(payload.password, "Temporary password", {
    username,
    email,
  });
  const passwordHash = await hashPassword(password);

  const row = await userRepository.create({
    branchId,
    fullName,
    username,
    email,
    passwordHash,
    role,
    isActive: payload.isActive ?? true,
    mustResetPassword: true,
  });

  return toUserDto(row);
}

export async function updateUser(
  id: number,
  payload: UpdateUserPayload
): Promise<UserDto> {
  const existing = await userRepository.findById(id);

  if (!existing) {
    throw new UserError("User not found", 404);
  }

  const fullName = payload.fullName?.trim();
  const username = payload.username?.trim();

  if (!fullName) {
    throw new UserError("Full name is required");
  }

  if (!username) {
    throw new UserError("Username is required");
  }

  const email = validateEmail(payload.email ?? "");
  await ensureUniqueEmail(email, id);

  const role = validateRole(payload.role ?? existing.role);
  const branchId = await validateBranchForRole(
    role,
    payload.branchId !== undefined ? payload.branchId : existing.branch_id
  );

  const row = await userRepository.update(id, {
    branchId,
    fullName,
    username,
    email,
    role,
    isActive: existing.is_active,
  });

  if (!row) {
    throw new UserError("User not found", 404);
  }

  return toUserDto(row);
}

const REMARKS_MAX_LENGTH = 500;

function normalizeRemarks(remarks: string | undefined): string | null {
  if (remarks === undefined) {
    return null;
  }

  if (typeof remarks !== "string") {
    throw new UserError("Remarks must be text");
  }

  const value = remarks.trim();

  if (!value) {
    return null;
  }

  if (value.length > REMARKS_MAX_LENGTH) {
    throw new UserError("Remarks must be 500 characters or less");
  }

  return value;
}

function validateDeactivationReason(reason: string | undefined): UserDeactivationReason {
  const normalized = reason?.trim().toUpperCase() ?? "";

  if (!normalized) {
    throw new UserError("Deactivation reason is required");
  }

  if (
    !(USER_DEACTIVATION_REASONS as readonly string[]).includes(normalized)
  ) {
    throw new UserError(
      "Reason must be Resignation, Retirement, Termination, Suspension, or Other"
    );
  }

  return normalized as UserDeactivationReason;
}

export function formatDeactivationAuditDescription(
  fullName: string,
  reason: UserDeactivationReason,
  remarks: string | null
): string {
  const reasonLabel = USER_DEACTIVATION_REASON_LABELS[reason];
  const remarksSuffix = remarks ? ` Remarks: ${remarks}` : "";
  return `Deactivated ${fullName}. Reason: ${reasonLabel}.${remarksSuffix}`;
}

export function formatReactivationAuditDescription(
  fullName: string,
  remarks: string | null
): string {
  const remarksSuffix = remarks ? ` Remarks: ${remarks}` : "";
  return `Reactivated ${fullName}.${remarksSuffix}`;
}

export async function deactivateUser(
  id: number,
  payload: DeactivateUserPayload,
  actorId: number
): Promise<DeactivateUserResult> {
  if (id === actorId) {
    throw new UserError("You cannot deactivate your own account", 403);
  }

  const existing = await userRepository.findById(id);

  if (!existing) {
    throw new UserError("User not found", 404);
  }

  if (!existing.is_active) {
    throw new UserError("User is already inactive");
  }

  const reason = validateDeactivationReason(payload.reason);
  const remarks = normalizeRemarks(payload.remarks);

  const row = await withTransaction(async (executor) => {
    const updated = await userRepository.updateStatus(id, false, executor);

    if (!updated) {
      throw new UserError("User not found", 404);
    }

    await userSessionRepository.revokeAllUserSessions(id, executor);
    return updated;
  });

  return {
    user: toUserDto(row),
    reason,
    remarks,
  };
}

export async function reactivateUser(
  id: number,
  payload: ReactivateUserPayload
): Promise<ReactivateUserResult> {
  const existing = await userRepository.findById(id);

  if (!existing) {
    throw new UserError("User not found", 404);
  }

  if (existing.is_active) {
    throw new UserError("User is already active");
  }

  const remarks = normalizeRemarks(payload.remarks);
  const row = await userRepository.updateStatus(id, true);

  if (!row) {
    throw new UserError("User not found", 404);
  }

  return {
    user: toUserDto(row),
    remarks,
  };
}

export async function transferUserBranch(
  id: number,
  payload: TransferUserBranchPayload,
  transferredBy: number
): Promise<UserDto> {
  const existing = await userRepository.findById(id);

  if (!existing) {
    throw new UserError("User not found", 404);
  }

  if (
    existing.role !== USER_ROLES.MAKER &&
    existing.role !== USER_ROLES.CHECKER &&
    existing.role !== USER_ROLES.TELLER
  ) {
    throw new UserError(
      "Only makers, checkers, and tellers can be transferred between branches"
    );
  }

  const newBranchId = payload.branchId;

  if (newBranchId === undefined || !Number.isInteger(newBranchId) || newBranchId <= 0) {
    throw new UserError("A valid new branch is required");
  }

  const branch = await branchRepository.findById(newBranchId);
  if (!branch) {
    throw new UserError("Branch not found", 404);
  }

  if (existing.branch_id === newBranchId) {
    throw new UserError("New branch must be different from the current branch");
  }

  const row = await withTransaction(async (executor) => {
    await employeeBranchHistoryRepository.insert(
      {
        userId: id,
        oldBranchId: existing.branch_id,
        newBranchId,
        transferredBy,
        remarks: payload.remarks,
      },
      executor
    );

    const updatedId = await userRepository.updateBranchId(
      id,
      newBranchId,
      executor
    );

    if (!updatedId) {
      throw new UserError("User not found", 404);
    }

    const updatedUser = await userRepository.findById(updatedId, executor);

    if (!updatedUser) {
      throw new UserError("User not found", 404);
    }

    return updatedUser;
  });

  return toUserDto(row);
}

export async function resetUserPassword(
  id: number,
  payload: ResetPasswordPayload
): Promise<UserDto> {
  const existing = await userRepository.findById(id);

  if (!existing) {
    throw new UserError("User not found", 404);
  }

  const password = validateNewPassword(payload.password, "Password", {
    username: existing.username,
    email: existing.email,
  });
  const passwordHash = await hashPassword(password);

  const row = await userRepository.updatePassword(id, passwordHash, true);

  if (!row) {
    throw new UserError("User not found", 404);
  }

  return toUserDto(row);
}

export async function changeOwnPassword(
  authenticatedUser: AuthenticatedUser,
  payload: ChangeOwnPasswordPayload
): Promise<UserDto> {
  const existing = await userRepository.findById(authenticatedUser.id);

  if (!existing) {
    throw new UserError("User not found", 404);
  }

  const currentPassword = requireEnteredPassword(
    payload.currentPassword,
    "Current password"
  );
  const newPassword = validateNewPassword(payload.newPassword, "New password", {
    username: existing.username,
    email: existing.email,
  });

  const passwordMatches = await comparePassword(currentPassword, existing.password_hash);
  if (!passwordMatches) {
    throw new UserError("Current password is incorrect", 400);
  }

  if (currentPassword.toLowerCase() === newPassword.toLowerCase()) {
    throw new UserError("New password must be different from the current password");
  }

  const passwordHash = await hashPassword(newPassword);
  const row = await userRepository.updatePassword(existing.id, passwordHash, false);

  if (!row) {
    throw new UserError("User not found", 404);
  }

  return toUserDto(row);
}
