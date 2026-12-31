"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { PASSWORD_POLICY_HINT } from "@saptakoshi/shared";
import { ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import {
  fetchPasswordResetTokenStatus,
  resetPasswordWithEmailToken,
} from "@/features/auth/api";
import {
  createForgotPasswordResetSchema,
  type ForgotPasswordResetFormValues,
} from "@/features/auth/forgot-password-schema";
import { loginPathWithEmail } from "@/features/auth/login-email";

type ForgotPasswordResetFormProps = {
  token: string;
  loginPath: string;
  forgotPasswordPath: string;
  description?: string;
};

export function ForgotPasswordResetForm({
  token,
  loginPath,
  forgotPasswordPath,
  description = "Choose a new password for your staff account",
}: ForgotPasswordResetFormProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(
    token ? null : "This reset link is invalid or has expired"
  );
  const [isCheckingToken, setIsCheckingToken] = useState(Boolean(token));
  const [identity, setIdentity] = useState<{ username?: string; email?: string }>(
    {}
  );
  const signInHref = loginPathWithEmail(loginPath, identity.email);

  const schema = useMemo(
    () => createForgotPasswordResetSchema(() => identity),
    [identity]
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordResetFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  useEffect(() => {
    if (!token) {
      return;
    }

    let cancelled = false;

    void fetchPasswordResetTokenStatus(token)
      .then((status) => {
        if (cancelled) return;
        setIdentity({
          username: status.username,
          email: status.email,
        });
        setTokenError(null);
      })
      .catch((error) => {
        if (cancelled) return;
        setTokenError(
          error instanceof ApiError
            ? error.message
            : "This reset link is invalid or has expired"
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsCheckingToken(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onSubmit(values: ForgotPasswordResetFormValues) {
    setApiError(null);

    try {
      const message = await resetPasswordWithEmailToken(token, values.password);
      setStatusMessage(message);
    } catch (error) {
      if (error instanceof ApiError) {
        setApiError(error.message);
        return;
      }

      setApiError("Unable to update password. Please try again.");
    }
  }

  return (
    <Card className="w-full max-w-md overflow-hidden">
      <div className="border-b border-brand-blue-15 bg-brand-blue-05 px-8 py-4 lg:hidden">
        <h2 className="text-lg font-bold text-brand-blue">Reset password</h2>
        <p className="mt-0.5 text-sm text-brand-black-75">{description}</p>
      </div>
      <CardContent className="px-8 py-8">
        {isCheckingToken ? (
          <div className="flex justify-center py-8">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-blue-25 border-t-brand-blue" />
          </div>
        ) : tokenError ? (
          <div className="space-y-5">
            <div
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              role="alert"
            >
              {tokenError}
            </div>
            <Button href={forgotPasswordPath} className="w-full">
              Request a new reset link
            </Button>
            <p className="text-center text-sm text-brand-black-75">
              <Link
                href={signInHref}
                className="font-semibold text-brand-blue hover:underline"
              >
                Back to sign in
              </Link>
            </p>
          </div>
        ) : statusMessage ? (
          <div className="space-y-5">
            <div
              className="rounded-lg border border-brand-green-15 bg-brand-green-05 px-4 py-3 text-sm text-brand-black"
              role="status"
            >
              <p className="font-medium text-brand-green">{statusMessage}</p>
            </div>
            <Button href={signInHref} className="w-full">
              Sign in
            </Button>
          </div>
        ) : (
          <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            {apiError ? (
              <div
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                role="alert"
              >
                {apiError}
              </div>
            ) : null}

            <Input
              label="New Password"
              type="password"
              autoComplete="new-password"
              placeholder="Enter new password"
              hint={PASSWORD_POLICY_HINT}
              error={errors.password?.message}
              {...register("password")}
            />

            <Input
              label="Confirm New Password"
              type="password"
              autoComplete="new-password"
              placeholder="Confirm new password"
              error={errors.confirmPassword?.message}
              {...register("confirmPassword")}
            />

            <Button type="submit" className="w-full" isLoading={isSubmitting}>
              Update Password
            </Button>

            <p className="text-center text-sm text-brand-black-75">
              <Link
                href={signInHref}
                className="font-semibold text-brand-blue hover:underline"
              >
                Back to sign in
              </Link>
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
