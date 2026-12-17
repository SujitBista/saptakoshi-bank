import { z } from "zod";
import {
  getPasswordPolicyError,
  type PasswordPolicyContext,
} from "@saptakoshi/shared";

export function passwordFieldSchema(
  label: string,
  getIdentity?: () => Pick<PasswordPolicyContext, "username" | "email">
) {
  return z.string().trim().superRefine((value, context) => {
    const identity = getIdentity?.() ?? {};
    const message = getPasswordPolicyError(value, {
      label,
      username: identity.username,
      email: identity.email,
    });

    if (message) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message,
      });
    }
  });
}
