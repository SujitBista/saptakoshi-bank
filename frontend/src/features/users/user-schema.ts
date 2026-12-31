import { getPasswordPolicyError } from "@saptakoshi/shared";
import { z } from "zod";
import { passwordFieldSchema } from "@/lib/password-schema";

const roleSchema = z.enum(["ADMIN", "MAKER", "CHECKER", "TELLER"]);
const statusSchema = z.enum(["active", "inactive"]);

export const userCreateFormSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(1, "Full name is required")
      .max(100, "Full name must be 100 characters or less"),
    username: z
      .string()
      .trim()
      .min(1, "Username is required")
      .max(50, "Username must be 50 characters or less"),
    email: z
      .string()
      .trim()
      .min(1, "Email is required")
      .max(255, "Email must be 255 characters or less")
      .email("Enter a valid email address"),
    password: passwordFieldSchema("Temporary password"),
    branchId: z.string(),
    role: roleSchema,
    status: statusSchema,
  })
  .superRefine((values, context) => {
    const passwordError = getPasswordPolicyError(values.password, {
      label: "Temporary password",
      username: values.username,
      email: values.email,
    });
    const strengthError = getPasswordPolicyError(values.password, {
      label: "Temporary password",
    });

    if (passwordError && passwordError !== strengthError) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: passwordError,
        path: ["password"],
      });
    }

    if (
      (values.role === "MAKER" ||
        values.role === "CHECKER" ||
        values.role === "TELLER") &&
      !values.branchId
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Branch is required for ${values.role} role`,
        path: ["branchId"],
      });
    }
  });

export const userEditFormSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(1, "Full name is required")
      .max(100, "Full name must be 100 characters or less"),
    username: z
      .string()
      .trim()
      .min(1, "Username is required")
      .max(50, "Username must be 50 characters or less"),
    email: z
      .string()
      .trim()
      .min(1, "Email is required")
      .max(255, "Email must be 255 characters or less")
      .email("Enter a valid email address"),
    branchId: z.string(),
    role: roleSchema,
  })
  .superRefine((values, context) => {
    if (
      (values.role === "MAKER" ||
        values.role === "CHECKER" ||
        values.role === "TELLER") &&
      !values.branchId
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Branch is required for ${values.role} role`,
        path: ["branchId"],
      });
    }
  });

export function createResetPasswordSchema(
  getIdentity: () => { username?: string; email?: string }
) {
  return z.object({
    password: passwordFieldSchema("Password", getIdentity),
  });
}

const resetPasswordSchema = createResetPasswordSchema(() => ({}));

export const transferBranchSchema = z
  .object({
    branchId: z.string().trim().min(1, "New branch is required"),
    remarks: z.string().trim().max(500, "Remarks must be 500 characters or less"),
  })
  .superRefine((values, context) => {
    if (!values.branchId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "New branch is required",
        path: ["branchId"],
      });
    }
  });

export const deactivateUserSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Deactivation reason is required")
    .refine(
      (value) =>
        ["RESIGNATION", "RETIREMENT", "TERMINATION", "SUSPENSION", "OTHER"].includes(
          value
        ),
      "Reason must be Resignation, Retirement, Termination, Suspension, or Other"
    ),
  remarks: z.string().trim().max(500, "Remarks must be 500 characters or less"),
});

export const reactivateUserSchema = z.object({
  remarks: z.string().trim().max(500, "Remarks must be 500 characters or less"),
});

export type UserCreateFormSchemaValues = z.infer<typeof userCreateFormSchema>;
export type UserEditFormSchemaValues = z.infer<typeof userEditFormSchema>;
export type ResetPasswordSchemaValues = z.infer<typeof resetPasswordSchema>;
export type TransferBranchSchemaValues = z.infer<typeof transferBranchSchema>;
export type DeactivateUserSchemaValues = z.infer<typeof deactivateUserSchema>;
export type ReactivateUserSchemaValues = z.infer<typeof reactivateUserSchema>;
