import { Router } from "express";
import {
  getDailyCashDenominationReport,
  getDailyCashDenominationReportDetail,
} from "../controllers/admin-daily-cash-denomination.controller";
import { requireAdmin, requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.use(requireAuth, requireAdmin);
router.get("/", getDailyCashDenominationReport);
router.get("/:id", getDailyCashDenominationReportDetail);

export default router;
