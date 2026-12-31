import nodemailer from "nodemailer";

export class MailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MailError";
  }
}

export interface PasswordResetEmailInput {
  to: string;
  fullName: string;
  resetUrl: string;
}

function smtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

function getAppUrl(): string {
  return (process.env.APP_URL ?? "http://127.0.0.1:8081").replace(/\/$/, "");
}

export function buildPasswordResetUrl(path: string, token: string): string {
  const url = new URL(path, `${getAppUrl()}/`);
  url.searchParams.set("token", token);
  return url.toString();
}

function createTransport() {
  const port = Number(process.env.SMTP_PORT ?? 587);
  const secure =
    process.env.SMTP_SECURE === "true" || process.env.SMTP_SECURE === "1";

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number.isFinite(port) ? port : 587,
    secure,
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
  });
}

export async function sendPasswordResetEmail(
  input: PasswordResetEmailInput
): Promise<void> {
  const from =
    process.env.SMTP_FROM?.trim() ||
    "Saptakoshi Development Bank <noreply@saptakoshi.com>";
  const subject = "Reset your Saptakoshi Development Bank password";
  const text = [
    `Hello ${input.fullName},`,
    "",
    "We received a request to reset the password for your staff account.",
    "Open this link to choose a new password. The link expires in 1 hour.",
    "",
    input.resetUrl,
    "",
    "If you did not request this, you can ignore this email.",
  ].join("\n");
  const html = `
    <p>Hello ${escapeHtml(input.fullName)},</p>
    <p>We received a request to reset the password for your staff account.</p>
    <p>Open this link to choose a new password. The link expires in 1 hour.</p>
    <p><a href="${escapeHtml(input.resetUrl)}">Reset password</a></p>
    <p>If you did not request this, you can ignore this email.</p>
  `;

  if (!smtpConfigured()) {
    if (process.env.NODE_ENV === "production") {
      throw new MailError("Email delivery is not configured");
    }

    console.info(
      `[password-reset] SMTP is not configured. Reset link for ${input.to}: ${input.resetUrl}`
    );
    return;
  }

  try {
    await createTransport().sendMail({
      from,
      to: input.to,
      subject,
      text,
      html,
    });
  } catch (error) {
    console.error("Unable to send password reset email:", error);
    throw new MailError("Unable to send the reset email");
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
