"use client";

import { z } from "zod";
import { passwordFieldSchema } from "@/lib/password-schema";

export function createOwnPasswordResetSchema(
  getIdentity: () => { username?: string; email?: string }
) {
  return z
    .object({
      currentPassword: z.string().trim().min(1, "Current password is required"),
      newPassword: passwordFieldSchema("New password", getIdentity),
      confirmPassword: z.string().trim().min(1, "Please confirm the new password"),
    })
    .superRefine((values, context) => {
      if (
        values.currentPassword &&
        values.newPassword &&
        values.currentPassword.toLowerCase() === values.newPassword.toLowerCase()
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "New password must be different from the current password",
          path: ["newPassword"],
        });
      }

      if (values.newPassword !== values.confirmPassword) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Passwords do not match",
          path: ["confirmPassword"],
        });
      }
    });
}

const ownPasswordResetSchema = createOwnPasswordResetSchema(() => ({}));

export type OwnPasswordResetSchemaValues = z.infer<typeof ownPasswordResetSchema>;
