import { AuthPortalLayout } from "@/components/layout/AuthPortalLayout";
import { ForgotPasswordForm } from "@/features/auth/ForgotPasswordForm";
import { forgotPasswordSchema } from "@/features/auth/forgot-password-schema";
import { emailFromSearchParam } from "@/features/auth/login-email";

export default async function AdminForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>;
}) {
  const defaultEmail = emailFromSearchParam((await searchParams).email);
  const hasEmail = forgotPasswordSchema.safeParse({ email: defaultEmail }).success;
  const description = hasEmail
    ? "Sending a reset link to your email"
    : "Enter your admin email to receive a reset link";

  return (
    <AuthPortalLayout
      portal="admin"
      title="Forgot password"
      description={description}
    >
      <ForgotPasswordForm
        loginPath="/admin/login"
        description={description}
        defaultEmail={defaultEmail}
      />
    </AuthPortalLayout>
  );
}
