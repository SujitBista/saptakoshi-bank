import { Router } from "express";
import { APP_NAME } from "@saptakoshi/shared";
import adminAmlTrainingMaterialRoutes from "./admin-aml-training-material.routes";
import adminCreditTrainingMaterialRoutes from "./admin-credit-training-material.routes";
import adminOperationTrainingMaterialRoutes from "./admin-operation-training-material.routes";
import adminRiskTrainingMaterialRoutes from "./admin-risk-training-material.routes";
import adminItTrainingMaterialRoutes from "./admin-it-training-material.routes";
import adminCircularRoutes from "./admin-circular.routes";
import adminPolicyRoutes from "./admin-policy.routes";
import adminProductPaperRoutes from "./admin-product-paper.routes";
import accountOpeningDocumentRoutes from "./account-opening-document.routes";
import adminUploadBackupRoutes from "./admin-upload-backup.routes";
import adminAuthRoutes from "./admin-auth.routes";
import branchRoutes from "./branch.routes";
import dbTestRoutes from "./db-test.routes";
import healthRoutes from "./health.routes";
import amlTrainingMaterialRoutes from "./aml-training-material.routes";
import creditTrainingMaterialRoutes from "./credit-training-material.routes";
import dailyCashDenominationRoutes from "./daily-cash-denomination.routes";
import operationTrainingMaterialRoutes from "./operation-training-material.routes";
import riskTrainingMaterialRoutes from "./risk-training-material.routes";
import itTrainingMaterialRoutes from "./it-training-material.routes";
import circularRoutes from "./circular.routes";
import policyRoutes from "./policy.routes";
import productPaperRoutes from "./product-paper.routes";
import userRoutes from "./user.routes";

const router = Router();

router.get("/", (_req, res) => {
  res.json({ message: `${APP_NAME} API` });
});

router.use("/account-opening-documents", accountOpeningDocumentRoutes);
router.use("/admin/auth", adminAuthRoutes);
router.use("/admin/branches", branchRoutes);
router.use("/admin/aml-training-materials", adminAmlTrainingMaterialRoutes);
router.use("/admin/credit-training-materials", adminCreditTrainingMaterialRoutes);
router.use("/admin/operation-training-materials", adminOperationTrainingMaterialRoutes);
router.use("/admin/risk-training-materials", adminRiskTrainingMaterialRoutes);
router.use("/admin/it-training-materials", adminItTrainingMaterialRoutes);
router.use("/admin/circulars", adminCircularRoutes);
router.use("/admin/policies", adminPolicyRoutes);
router.use("/admin/product-papers", adminProductPaperRoutes);
router.use("/admin/users", userRoutes);
router.use("/admin/upload-backups", adminUploadBackupRoutes);
router.use("/health", healthRoutes);
router.use("/aml-training-materials", amlTrainingMaterialRoutes);
router.use("/credit-training-materials", creditTrainingMaterialRoutes);
router.use("/daily-cash-denominations", dailyCashDenominationRoutes);
router.use("/operation-training-materials", operationTrainingMaterialRoutes);
router.use("/risk-training-materials", riskTrainingMaterialRoutes);
router.use("/it-training-materials", itTrainingMaterialRoutes);
router.use("/circulars", circularRoutes);
router.use("/policies", policyRoutes);
router.use("/product-papers", productPaperRoutes);
router.use("/db-test", dbTestRoutes);

export default router;
