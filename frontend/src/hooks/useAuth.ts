"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { UserRole } from "@saptakoshi/shared";
import { IDLE_TIMEOUT_MS, USER_ROLES } from "@saptakoshi/shared";
import {
  logoutCurrentSession,
  validateCurrentSession,
} from "@/features/auth/api";
import { subscribeUnauthorized } from "@/lib/api-client";
import {
  AUTH_TOKEN_STORAGE_KEY,
  getResetPasswordPathForRole,
  getSessionIdleMs,
  getUser,
  isAuthenticated,
  markIdleLogout,
  recordSessionActivity,
  removeToken,
} from "@/lib/auth";

type UseAuthOptions = {
  requiredRole?: UserRole;
  allowedRoles?: UserRole[];
  loginPath?: string;
  forbiddenPath?: string;
};

function subscribeToHydration() {
  return () => {};
}

function getClientHydrationSnapshot() {
  return true;
}

function getServerHydrationSnapshot() {
  return false;
}

function isRoleAllowed(
  userRole: UserRole,
  requiredRole?: UserRole,
  allowedRoles?: UserRole[]
): boolean {
  if (allowedRoles && allowedRoles.length > 0) {
    return allowedRoles.includes(userRole);
  }

  if (requiredRole) {
    return userRole === requiredRole;
  }

  return true;
}

export function useAuth(options: UseAuthOptions = {}) {
  const {
    requiredRole,
    allowedRoles,
    loginPath = "/login",
    forbiddenPath = "/dashboard",
  } = options;
  const router = useRouter();
  const pathname = usePathname();
  const loggingOut = useRef(false);
  const hasHydrated = useSyncExternalStore(
    subscribeToHydration,
    getClientHydrationSnapshot,
    getServerHydrationSnapshot
  );
  const storedUser = hasHydrated ? getUser() : null;
  const allowedRolesKey = allowedRoles?.join("|") ?? "";
  const resetPasswordPath = storedUser
    ? getResetPasswordPathForRole(storedUser.role)
    : null;
  const isReady = storedUser
    ? isRoleAllowed(storedUser.role, requiredRole, allowedRoles) &&
      (!storedUser.mustResetPassword || pathname === resetPasswordPath)
    : false;

  useEffect(() => {
    return subscribeUnauthorized(() => {
      if (getSessionIdleMs() >= IDLE_TIMEOUT_MS) {
        markIdleLogout();
      }
      removeToken();
      router.replace(loginPath);
    });
  }, [loginPath, router]);

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== AUTH_TOKEN_STORAGE_KEY || event.newValue) return;
      router.replace(loginPath);
    }

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [loginPath, router]);

  useEffect(() => {
    if (!isAuthenticated() || loggingOut.current) return;

    void validateCurrentSession().catch(() => {
      // A rejected session ends through subscribeUnauthorized.
      // A network failure leaves the current page in place.
    });
  }, [pathname]);

  useEffect(() => {
    if (!isAuthenticated()) return;

    recordSessionActivity();
    let lastHeartbeatAt = Date.now();
    let heartbeatTimer = 0;

    function sendHeartbeat() {
      if (loggingOut.current) return;
      lastHeartbeatAt = Date.now();
      void validateCurrentSession().catch(() => {
        // A rejected session ends through subscribeUnauthorized.
      });
    }

    function onActivity() {
      recordSessionActivity();
      if (loggingOut.current) return;

      const now = Date.now();
      if (now - lastHeartbeatAt >= 30_000) {
        sendHeartbeat();
      }

      window.clearTimeout(heartbeatTimer);
      heartbeatTimer = window.setTimeout(sendHeartbeat, 2_000);
    }

    function signOutIfIdle() {
      if (getSessionIdleMs() >= IDLE_TIMEOUT_MS) {
        void endSession("idle");
      }
    }

    const events = ["mousemove", "pointerdown", "keydown", "scroll", "touchstart"];
    for (const eventName of events) {
      window.addEventListener(eventName, onActivity, { passive: true });
    }
    document.addEventListener("visibilitychange", signOutIfIdle);
    const idleTimer = window.setInterval(signOutIfIdle, 1_000);

    return () => {
      window.clearTimeout(heartbeatTimer);
      window.clearInterval(idleTimer);
      document.removeEventListener("visibilitychange", signOutIfIdle);
      for (const eventName of events) {
        window.removeEventListener(eventName, onActivity);
      }
    };
    // endSession is recreated each render and reads the latest login path
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!hasHydrated) return;

    if (!isAuthenticated()) {
      router.replace(loginPath);
      return;
    }

    if (!storedUser) {
      removeToken();
      router.replace(loginPath);
      return;
    }

    if (!isRoleAllowed(storedUser.role, requiredRole, allowedRoles)) {
      router.replace(
        storedUser.role === USER_ROLES.ADMIN ? "/admin/dashboard" : forbiddenPath
      );
      return;
    }

    const resetPasswordPath = getResetPasswordPathForRole(storedUser.role);
    if (
      storedUser.mustResetPassword &&
      resetPasswordPath &&
      pathname !== resetPasswordPath
    ) {
      router.replace(resetPasswordPath);
      return;
    }
    // router methods are stable; allowedRoles is keyed to avoid array identity loops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowedRolesKey, forbiddenPath, hasHydrated, loginPath, pathname, requiredRole]);

  async function endSession(reason?: "idle") {
    if (loggingOut.current) return;
    loggingOut.current = true;

    if (reason === "idle") {
      markIdleLogout();
    }

    try {
      await logoutCurrentSession(reason);
    } catch {
      // The browser session still ends. A second attempt cannot revive a cleared token.
    } finally {
      removeToken();
      router.replace(loginPath);
    }
  }

  function handleLogout() {
    void endSession();
  }

  return {
    user: isReady ? storedUser : null,
    isReady,
    handleLogout,
  };
}
