"use client";

import { useEffect, useRef, useState } from "react";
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
import { loginPathWithEmail } from "@/features/auth/login-email";

type ForgotPasswordFormProps = {
  loginPath: string;
  description?: string;
  defaultEmail?: string;
};

function isValidEmail(email: string): boolean {
  return forgotPasswordSchema.safeParse({ email }).success;
}

export function ForgotPasswordForm({
  loginPath,
  description = "Enter your staff email to receive a reset link",
  defaultEmail = "",
}: ForgotPasswordFormProps) {
  const initialEmail = defaultEmail.trim();
  const canAutoSend = isValidEmail(initialEmail);
  const autoSendStarted = useRef(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState(
    canAutoSend ? initialEmail : ""
  );
  const [isAutoSending, setIsAutoSending] = useState(canAutoSend);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: initialEmail,
    },
  });

  async function sendResetLink(email: string) {
    setApiError(null);
    setStatusMessage(null);

    try {
      const message = await requestPasswordReset(email);
      setSubmittedEmail(email);
      setStatusMessage(message);
    } catch (error) {
      if (error instanceof ApiError) {
        setApiError(error.message);
        return;
      }

      setApiError("Unable to connect to the server. Please try again.");
    } finally {
      setIsAutoSending(false);
    }
  }

  async function onSubmit(values: ForgotPasswordFormValues) {
    await sendResetLink(values.email.trim());
  }

  useEffect(() => {
    if (!canAutoSend || autoSendStarted.current) {
      return;
    }

    autoSendStarted.current = true;
    void sendResetLink(initialEmail);
  }, [canAutoSend, initialEmail]);

  const showEmailForm = !statusMessage && !isAutoSending;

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

          {isAutoSending ? (
            <div className="flex justify-center py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-blue-25 border-t-brand-blue" />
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
          ) : null}

          {showEmailForm ? (
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="you@saptakoshi.com"
              error={errors.email?.message}
              {...register("email")}
            />
          ) : null}

          {showEmailForm ? (
            <Button type="submit" className="w-full" isLoading={isSubmitting}>
              Send reset link
            </Button>
          ) : null}

          <p className="text-center text-sm text-brand-black-75">
            <Link
              href={loginPathWithEmail(loginPath, submittedEmail || initialEmail)}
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
