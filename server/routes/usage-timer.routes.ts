import { Router } from "express";
import {
  getUsageTimerController,
  pauseUsageTimerController,
  resumeUsageTimerController,
  tickUsageTimerController
} from "../controllers/usage-timer.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { usageTimerPauseSchema, usageTimerTickSchema } from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const usageTimerRouter = Router();

usageTimerRouter.use(requireAuth);

usageTimerRouter.get("/", asyncHandler(getUsageTimerController));
usageTimerRouter.post("/tick", validateBody(usageTimerTickSchema), asyncHandler(tickUsageTimerController));
usageTimerRouter.post("/pause", validateBody(usageTimerPauseSchema), asyncHandler(pauseUsageTimerController));
usageTimerRouter.post("/resume", asyncHandler(resumeUsageTimerController));
