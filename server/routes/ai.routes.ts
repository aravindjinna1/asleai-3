import express, { Router } from "express";
import {
  bridgeStatusController,
  chatNonStreamController,
  chatStreamController,
  ocrCaptureController,
  ocrImageController,
  openProviderController,
  prewarmBridgeController,
  releaseBridgeController,
  speechStatusController,
  transcribePcmController
} from "../controllers/ai.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { aiStreamLimiter, ocrLimiter } from "../middleware/rateLimit.middleware";
import { validateBody } from "../middleware/validate.middleware";
import {
  chatRequestSchema,
  ocrCaptureSchema,
  ocrImageSchema,
  openProviderSchema,
  prewarmBridgeSchema
} from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const aiRouter = Router();

aiRouter.get("/bridge/status", requireAuth, asyncHandler(bridgeStatusController));
aiRouter.post(
  "/bridge/prewarm",
  requireAuth,
  validateBody(prewarmBridgeSchema),
  asyncHandler(prewarmBridgeController)
);
aiRouter.post("/bridge/release", requireAuth, asyncHandler(releaseBridgeController));
aiRouter.post("/open", requireAuth, validateBody(openProviderSchema), asyncHandler(openProviderController));
aiRouter.post("/chat/stream", requireAuth, aiStreamLimiter, validateBody(chatRequestSchema), asyncHandler(chatStreamController));
aiRouter.post("/chat", requireAuth, aiStreamLimiter, validateBody(chatRequestSchema), asyncHandler(chatNonStreamController));
aiRouter.post("/ocr", requireAuth, ocrLimiter, validateBody(ocrImageSchema), asyncHandler(ocrImageController));
aiRouter.post("/ocr-capture", requireAuth, ocrLimiter, validateBody(ocrCaptureSchema), asyncHandler(ocrCaptureController));
aiRouter.get("/speech/status", asyncHandler(speechStatusController));
aiRouter.post(
  "/transcribe-pcm",
  requireAuth,
  express.raw({ type: "application/octet-stream", limit: "15mb" }),
  asyncHandler(transcribePcmController)
);
