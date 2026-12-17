import { Router } from "express";
import {
  login,
  logout,
  resetOwnPassword,
  session,
} from "../controllers/admin-auth.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.post("/login", login);
router.post("/logout", requireAuth, logout);
router.get("/session", requireAuth, session);
router.patch("/reset-password", requireAuth, resetOwnPassword);

export default router;
