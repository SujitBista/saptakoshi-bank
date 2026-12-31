import { Router } from "express";
import {
  getUser,
  getUsers,
  patchUserDeactivate,
  patchUserReactivate,
  patchUserResetPassword,
  patchUserTransfer,
  postUser,
  putUser,
} from "../controllers/user.controller";
import { requireAdmin, requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.use(requireAuth, requireAdmin);

router.get("/", getUsers);
router.post("/", postUser);
router.get("/:id", getUser);
router.put("/:id", putUser);
router.patch("/:id/deactivate", patchUserDeactivate);
router.patch("/:id/reactivate", patchUserReactivate);
router.patch("/:id/transfer", patchUserTransfer);
router.patch("/:id/reset-password", patchUserResetPassword);

export default router;
