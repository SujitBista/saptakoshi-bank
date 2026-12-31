"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent } from "@/components/ui/Card";
import { requestPasswordReset } from "@/features/auth/api";
import {
  forgotPasswordSchema,
  type ForgotPasswordFormValues,
} from "@/features/auth/forgot-password-schema";

type ForgotPasswordFormProps = {
  loginPath: string;
  description?: string;
};

export function ForgotPasswordForm({
  loginPath,
  description = "Enter your staff email to receive a reset link",
}: ForgotPasswordFormProps) {
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  async function onSubmit(values: ForgotPasswordFormValues) {
    setApiError(null);
    setStatusMessage(null);

    try {
      const message = await requestPasswordReset(values.email.trim());
      setStatusMessage(message);
    } catch (error) {
      if (error instanceof ApiError) {
        setApiError(error.message);
        return;
      }

      setApiError("Unable to connect to the server. Please try again.");
    }
  }

  return (
    <Card className="w-full max-w-md overflow-hidden">
      <div className="border-b border-brand-blue-15 bg-brand-blue-05 px-8 py-4 lg:hidden">
        <h2 className="text-lg font-bold text-brand-blue">Forgot password</h2>
        <p className="mt-0.5 text-sm text-brand-black-75">{description}</p>
      </div>
      <CardContent className="px-8 py-8">
        <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
          {apiError ? (
            <div
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              role="alert"
            >
              {apiError}
            </div>
          ) : null}

          {statusMessage ? (
            <div
              className="rounded-lg border border-brand-green-15 bg-brand-green-05 px-4 py-3 text-sm text-brand-black"
              role="status"
            >
              <p className="font-medium text-brand-green">{statusMessage}</p>
              <p className="mt-1 text-brand-black-75">
                If you do not receive an email, contact an administrator.
              </p>
            </div>
          ) : (
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="you@saptakoshi.com"
              error={errors.email?.message}
              {...register("email")}
            />
          )}

          {statusMessage ? null : (
            <Button type="submit" className="w-full" isLoading={isSubmitting}>
              Send reset link
            </Button>
          )}

          <p className="text-center text-sm text-brand-black-75">
            <Link
              href={loginPath}
              className="font-semibold text-brand-blue hover:underline"
            >
              Back to sign in
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
