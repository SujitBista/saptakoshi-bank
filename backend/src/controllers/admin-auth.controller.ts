import type { Request, Response } from "express";
import { USER_ROLES } from "@saptakoshi/shared";
import {
  changeOwnPassword,
  UserError,
} from "../services/user.service";
import {
  AuthError,
  login as adminLogin,
  logout as endSession,
  signOutDescription,
} from "../services/admin-auth.service";
import {
  getPasswordResetTokenStatus,
  requestPasswordReset,
  resetPasswordWithToken,
} from "../services/password-reset.service";
import { MailError } from "../services/mail.service";
import { clientIpAddress } from "../http/client-ip";
import { recordUserActivity } from "../services/user-activity.service";

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as {
    email?: string;
    password?: string;
  };

  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  try {
    const result = await adminLogin(email, password);
    void recordUserActivity({
      userId: result.user.id,
      action: "SIGNED_IN",
      description:
        result.user.role === USER_ROLES.ADMIN
          ? "Signed in to the admin portal"
          : "Signed in to the staff portal",
      ipAddress: clientIpAddress(req),
    });
    res.json(result);
  } catch (error) {
    if (error instanceof AuthError) {
      res.status(401).json({ error: error.message });
      return;
    }

    res.status(500).json({ error: "Login failed" });
  }
}

export async function logout(req: Request, res: Response): Promise<void> {
  if (!req.user?.sessionId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const result = await endSession(req.user.sessionId, req.user.id);

    if (result === "revoked") {
      const reason = req.body?.reason === "idle" ? "idle" : "manual";
      void recordUserActivity({
        userId: req.user.id,
        action: "SIGNED_OUT",
        description: signOutDescription(req.user.role, reason),
      });
    }

    res.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    res.status(500).json({ error: "Logout failed" });
  }
}

export async function session(_req: Request, res: Response): Promise<void> {
  res.json({ ok: true });
}

export async function resetOwnPassword(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const user = await changeOwnPassword(req.user, req.body);
    res.json({ user });
  } catch (error) {
    if (error instanceof UserError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }

    res.status(500).json({ error: "Password reset failed" });
  }
}

const FORGOT_PASSWORD_MESSAGE =
  "If an account exists for that email, a reset link has been sent.";

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const email = typeof req.body?.email === "string" ? req.body.email : "";

  try {
    const result = await requestPasswordReset(email);

    if (result.userId) {
      void recordUserActivity({
        userId: result.userId,
        action: "REQUESTED_PASSWORD_RESET",
        description: "Requested a password reset email",
        ipAddress: clientIpAddress(req),
      });
    }

    res.json({ message: FORGOT_PASSWORD_MESSAGE });
  } catch (error) {
    if (error instanceof AuthError) {
      res.status(400).json({ error: error.message });
      return;
    }

    if (error instanceof MailError) {
      res.status(500).json({
        error: "Unable to send the reset email. Please try again later.",
      });
      return;
    }

    res.status(500).json({ error: "Unable to process the password reset request" });
  }
}

export async function getResetPasswordToken(
  req: Request,
  res: Response
): Promise<void> {
  const token = typeof req.query.token === "string" ? req.query.token : "";

  try {
    const status = await getPasswordResetTokenStatus(token);
    res.json(status);
  } catch (error) {
    if (error instanceof AuthError) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.status(500).json({ error: "Unable to validate the reset link" });
  }
}

export async function resetPasswordWithEmailToken(
  req: Request,
  res: Response
): Promise<void> {
  const token = typeof req.body?.token === "string" ? req.body.token : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  try {
    const result = await resetPasswordWithToken(token, password);
    void recordUserActivity({
      userId: result.userId,
      action: "RESET_PASSWORD",
      description: "Reset password using the email link",
      ipAddress: clientIpAddress(req),
    });
    res.json({ message: "Password updated. You can now sign in." });
  } catch (error) {
    if (error instanceof AuthError) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.status(500).json({ error: "Password reset failed" });
  }
}
