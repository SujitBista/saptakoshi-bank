import { Router } from "express";
import {
  forgotPassword,
  getResetPasswordToken,
  login,
  logout,
  resetOwnPassword,
  resetPasswordWithEmailToken,
  session,
} from "../controllers/admin-auth.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.post("/login", login);
router.post("/logout", requireAuth, logout);
router.get("/session", requireAuth, session);
router.patch("/reset-password", requireAuth, resetOwnPassword);
router.post("/forgot-password", forgotPassword);
router.get("/reset-password", getResetPasswordToken);
router.post("/reset-password", resetPasswordWithEmailToken);

export default router;
