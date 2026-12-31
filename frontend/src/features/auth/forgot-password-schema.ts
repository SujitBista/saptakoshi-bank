import { z } from "zod";
import { passwordFieldSchema } from "@/lib/password-schema";

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .email("Enter a valid email address"),
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export function createForgotPasswordResetSchema(
  getIdentity: () => { username?: string; email?: string }
) {
  return z
    .object({
      password: passwordFieldSchema("Password", getIdentity),
      confirmPassword: z.string().trim().min(1, "Please confirm the new password"),
    })
    .superRefine((values, context) => {
      if (values.password !== values.confirmPassword) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Passwords do not match",
          path: ["confirmPassword"],
        });
      }
    });
}

export type ForgotPasswordResetFormValues = {
  password: string;
  confirmPassword: string;
};
