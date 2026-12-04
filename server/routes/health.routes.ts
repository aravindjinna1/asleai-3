import { Router } from "express";
import { publicLatestDesktopReleaseController } from "../controllers/admin.controller";
import { getHealthStatus } from "../services/health.service";
import { asyncHandler } from "../utils/errors";

export const healthRouter = Router();

healthRouter.get(
  "/health",
  asyncHandler(async (_req, res) => {
    const report = await getHealthStatus();
    res.status(report.ok ? 200 : 503).json(report);
  })
);

healthRouter.get(
  "/ready",
  asyncHandler(async (_req, res) => {
    const report = await getHealthStatus();
    res.status(report.ok ? 200 : 503).json({ ready: report.ok, db: report.db });
  })
);

healthRouter.get("/desktop/latest", asyncHandler(publicLatestDesktopReleaseController));
