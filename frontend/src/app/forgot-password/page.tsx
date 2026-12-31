import { AuthPortalLayout } from "@/components/layout/AuthPortalLayout";
import { ForgotPasswordForm } from "@/features/auth/ForgotPasswordForm";

export default function ForgotPasswordPage() {
  return (
    <AuthPortalLayout
      portal="staff"
      title="Forgot password"
      description="Enter your staff email to receive a reset link"
    >
      <ForgotPasswordForm loginPath="/login" />
    </AuthPortalLayout>
  );
}
