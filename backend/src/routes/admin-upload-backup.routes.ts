import { Router } from "express";
import {
  downloadUploadBackup,
  getUploadBackups,
  postUploadBackup,
  putBackupDestination,
} from "../controllers/upload-backup.controller";
import { requireAdmin, requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.use(requireAuth, requireAdmin);
router.get("/", getUploadBackups);
router.put("/destination", putBackupDestination);
router.post("/", postUploadBackup);
router.get("/:fileName/download", downloadUploadBackup);

export default router;
