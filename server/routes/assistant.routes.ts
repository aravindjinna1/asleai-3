import { Router } from "express";
import {
  homeAssistantChatController,
  homeAssistantPrewarmController
} from "../controllers/assistant.controller";
import { homeAssistantLimiter } from "../middleware/rateLimit.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { homeAssistantChatSchema, homeAssistantPrewarmSchema } from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const assistantRouter = Router();

assistantRouter.post(
  "/prewarm",
  homeAssistantLimiter,
  validateBody(homeAssistantPrewarmSchema),
  asyncHandler(homeAssistantPrewarmController)
);

assistantRouter.post(
  "/chat",
  homeAssistantLimiter,
  validateBody(homeAssistantChatSchema),
  asyncHandler(homeAssistantChatController)
);
