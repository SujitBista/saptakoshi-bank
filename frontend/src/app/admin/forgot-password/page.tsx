import { AuthPortalLayout } from "@/components/layout/AuthPortalLayout";
import { ForgotPasswordForm } from "@/features/auth/ForgotPasswordForm";

export default function AdminForgotPasswordPage() {
  return (
    <AuthPortalLayout
      portal="admin"
      title="Forgot password"
      description="Enter your admin email to receive a reset link"
    >
      <ForgotPasswordForm
        loginPath="/admin/login"
        description="Enter your admin email to receive a reset link"
      />
    </AuthPortalLayout>
  );
}
