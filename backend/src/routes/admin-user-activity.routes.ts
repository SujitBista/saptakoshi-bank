import { Router } from "express";
import { getUserActivities } from "../controllers/user-activity.controller";
import { requireAdmin, requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.use(requireAuth, requireAdmin);
router.get("/", getUserActivities);

export default router;
