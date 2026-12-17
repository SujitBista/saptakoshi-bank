import type { AuthUser } from "@saptakoshi/shared";
import { USER_ROLES, normalizeUserRole } from "@saptakoshi/shared";

export const AUTH_TOKEN_STORAGE_KEY = "saptakoshi_token";
const TOKEN_KEY = AUTH_TOKEN_STORAGE_KEY;
const USER_KEY = "saptakoshi_user";
const LAST_ACTIVITY_KEY = "saptakoshi_last_activity";
const IDLE_LOGOUT_KEY = "saptakoshi_idle_logout";
const LEGACY_TOKEN_KEY = "saptakoshi_admin_token";
const LEGACY_USER_KEY = "saptakoshi_admin_user";

function migrateLegacyStorage(): void {
  if (typeof window === "undefined") return;

  const legacyToken = localStorage.getItem(LEGACY_TOKEN_KEY);
  if (legacyToken && !localStorage.getItem(TOKEN_KEY)) {
    localStorage.setItem(TOKEN_KEY, legacyToken);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
  }

  const legacyUser = localStorage.getItem(LEGACY_USER_KEY);
  if (legacyUser && !localStorage.getItem(USER_KEY)) {
    localStorage.setItem(USER_KEY, legacyUser);
    localStorage.removeItem(LEGACY_USER_KEY);
  }
}

export function saveToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
  recordSessionActivity();
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  migrateLegacyStorage();
  return localStorage.getItem(TOKEN_KEY);
}

export function removeToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(LAST_ACTIVITY_KEY);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  localStorage.removeItem(LEGACY_USER_KEY);
}

export function recordSessionActivity(): void {
  if (typeof window === "undefined") return;

  const now = Date.now();
  const current = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
  if (Number.isFinite(current) && now - current < 5_000) return;

  localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
}

export function getSessionIdleMs(): number {
  if (typeof window === "undefined") return 0;

  const lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
  if (!Number.isFinite(lastActivity)) return 0;

  return Math.max(0, Date.now() - lastActivity);
}

export function markIdleLogout(): void {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(IDLE_LOGOUT_KEY, "1");
}

export function hasIdleLogout(): boolean {
  if (typeof window === "undefined") return false;
  return sessionStorage.getItem(IDLE_LOGOUT_KEY) === "1";
}

export function clearIdleLogout(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(IDLE_LOGOUT_KEY);
}

export function isAuthenticated(): boolean {
  return Boolean(getToken());
}

export function saveUser(user: AuthUser): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    USER_KEY,
    JSON.stringify({
      ...user,
      role: normalizeUserRole(user.role),
      mustResetPassword: Boolean(user.mustResetPassword),
    })
  );
}

export function getUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  migrateLegacyStorage();

  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;

  try {
    const user = JSON.parse(raw) as AuthUser;
    return {
      ...user,
      role: normalizeUserRole(user.role),
      mustResetPassword: Boolean(user.mustResetPassword),
    };
  } catch {
    return null;
  }
}

export function getDashboardPathForRole(role: string): string {
  const normalizedRole = normalizeUserRole(role);

  if (normalizedRole === USER_ROLES.ADMIN) {
    return "/admin/dashboard";
  }

  if (normalizedRole === USER_ROLES.CHECKER) {
    return "/dashboard/document-review";
  }

  if (normalizedRole === USER_ROLES.TELLER) {
    return "/dashboard/daily-cash-denominations";
  }

  return "/dashboard";
}

export function getResetPasswordPathForRole(role: string): string {
  return normalizeUserRole(role) === USER_ROLES.ADMIN
    ? "/admin/reset-password"
    : "/dashboard/reset-password";
}

export function getLoginPathForRole(role: string): string {
  return role === "ADMIN" ? "/admin/login" : "/login";
}
