import type { AuthUser } from "@saptakoshi/shared";
import { apiClient } from "@/lib/api-client";
import { getToken } from "@/lib/auth";

interface ResetOwnPasswordResponse {
  user: AuthUser;
}

export async function logoutCurrentSession(reason?: "idle"): Promise<void> {
  const token = getToken();
  if (!token) return;

  await apiClient("/api/admin/auth/logout", {
    method: "POST",
    token,
    body: reason === "idle" ? { reason: "idle" } : undefined,
  });
}

export async function validateCurrentSession(): Promise<void> {
  const token = getToken();
  if (!token) return;

  await apiClient("/api/admin/auth/session", {
    token,
  });
}

export async function resetOwnPassword(
  currentPassword: string,
  newPassword: string
): Promise<AuthUser> {
  const response = await apiClient<ResetOwnPasswordResponse>(
    "/api/admin/auth/reset-password",
    {
      method: "PATCH",
      token: getToken(),
      body: {
        currentPassword,
        newPassword,
      },
    }
  );

  return response.user;
}
