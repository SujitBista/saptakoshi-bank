"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@/lib/api-client";
import { Dialog } from "@/components/ui/Dialog";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { deactivateUser, reactivateUser } from "@/features/users/api";
import {
  USER_DEACTIVATION_REASONS,
  type User,
} from "@/features/users/types";
import {
  deactivateUserSchema,
  reactivateUserSchema,
  type DeactivateUserSchemaValues,
  type ReactivateUserSchemaValues,
} from "@/features/users/user-schema";

interface UserStatusDialogProps {
  user: User | null;
  open: boolean;
  onClose: () => void;
  onSuccess: (user: User) => void;
}

export function UserStatusDialog({
  user,
  open,
  onClose,
  onSuccess,
}: UserStatusDialogProps) {
  const isDeactivating = user?.isActive ?? true;

  if (isDeactivating) {
    return (
      <DeactivateUserDialog
        user={user}
        open={open}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );
  }

  return (
    <ReactivateUserDialog
      user={user}
      open={open}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

function DeactivateUserDialog({
  user,
  open,
  onClose,
  onSuccess,
}: UserStatusDialogProps) {
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DeactivateUserSchemaValues>({
    resolver: zodResolver(deactivateUserSchema),
    defaultValues: {
      reason: "",
      remarks: "",
    },
  });

  async function handleFormSubmit(values: DeactivateUserSchemaValues) {
    if (!user) return;

    setApiError(null);

    try {
      const updatedUser = await deactivateUser(
        user.id,
        values.reason,
        values.remarks
      );
      onSuccess(updatedUser);
      reset();
      onClose();
    } catch (error) {
      if (error instanceof ApiError) {
        setApiError(error.message);
        return;
      }

      setApiError("Unable to deactivate user. Please try again.");
    }
  }

  function handleClose() {
    if (isSubmitting) return;
    setApiError(null);
    reset();
    onClose();
  }

  return (
    <Dialog
      open={open}
      title="Deactivate User"
      description={
        user
          ? `Deactivate ${user.fullName} (${user.email})? The account will be set to inactive, existing sessions will be revoked, and the user will no longer be able to sign in.`
          : undefined
      }
      confirmLabel="Deactivate"
      variant="danger"
      isLoading={isSubmitting}
      onConfirm={handleSubmit(handleFormSubmit)}
      onClose={handleClose}
    >
      <div className="space-y-4">
        {apiError ? (
          <div
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            {apiError}
          </div>
        ) : null}

        <Select
          label="Reason"
          options={[
            { value: "", label: "Select a reason" },
            ...USER_DEACTIVATION_REASONS,
          ]}
          error={errors.reason?.message}
          {...register("reason")}
        />

        <Textarea
          label="Remarks (optional)"
          placeholder="Additional details"
          rows={3}
          error={errors.remarks?.message}
          {...register("remarks")}
        />
      </div>
    </Dialog>
  );
}

function ReactivateUserDialog({
  user,
  open,
  onClose,
  onSuccess,
}: UserStatusDialogProps) {
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReactivateUserSchemaValues>({
    resolver: zodResolver(reactivateUserSchema),
    defaultValues: {
      remarks: "",
    },
  });

  async function handleFormSubmit(values: ReactivateUserSchemaValues) {
    if (!user) return;

    setApiError(null);

    try {
      const updatedUser = await reactivateUser(user.id, values.remarks);
      onSuccess(updatedUser);
      reset();
      onClose();
    } catch (error) {
      if (error instanceof ApiError) {
        setApiError(error.message);
        return;
      }

      setApiError("Unable to reactivate user. Please try again.");
    }
  }

  function handleClose() {
    if (isSubmitting) return;
    setApiError(null);
    reset();
    onClose();
  }

  return (
    <Dialog
      open={open}
      title="Reactivate User"
      description={
        user
          ? `Reactivate ${user.fullName} (${user.email})? The account will be set to active and the user will be able to sign in again.`
          : undefined
      }
      confirmLabel="Reactivate"
      isLoading={isSubmitting}
      onConfirm={handleSubmit(handleFormSubmit)}
      onClose={handleClose}
    >
      <div className="space-y-4">
        {apiError ? (
          <div
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            {apiError}
          </div>
        ) : null}

        <Textarea
          label="Remarks (optional)"
          placeholder="Reason for reactivation"
          rows={3}
          error={errors.remarks?.message}
          {...register("remarks")}
        />
      </div>
    </Dialog>
  );
}
