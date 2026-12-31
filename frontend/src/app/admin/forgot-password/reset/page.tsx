import { AuthPortalLayout } from "@/components/layout/AuthPortalLayout";
import { ForgotPasswordResetForm } from "@/features/auth/ForgotPasswordResetForm";

export default async function AdminForgotPasswordResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const tokenParam = (await searchParams).token;
  const token = Array.isArray(tokenParam) ? tokenParam[0] ?? "" : tokenParam ?? "";

  return (
    <AuthPortalLayout
      portal="admin"
      title="Reset password"
      description="Choose a new password for your admin account"
    >
      <ForgotPasswordResetForm
        token={token}
        loginPath="/admin/login"
        forgotPasswordPath="/admin/forgot-password"
        description="Choose a new password for your admin account"
      />
    </AuthPortalLayout>
  );
}
