import { AuthPortalLayout } from "@/components/layout/AuthPortalLayout";
import { ForgotPasswordResetForm } from "@/features/auth/ForgotPasswordResetForm";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const tokenParam = (await searchParams).token;
  const token = Array.isArray(tokenParam) ? tokenParam[0] ?? "" : tokenParam ?? "";

  return (
    <AuthPortalLayout
      portal="staff"
      title="Reset password"
      description="Choose a new password for your staff account"
    >
      <ForgotPasswordResetForm
        token={token}
        loginPath="/login"
        forgotPasswordPath="/forgot-password"
      />
    </AuthPortalLayout>
  );
}
