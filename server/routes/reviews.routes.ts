import { Router } from "express";
import { createReviewController } from "../controllers/reviews.controller";
import { reviewSubmitLimiter } from "../middleware/rateLimit.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { createReviewSchema } from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const reviewsRouter = Router();

reviewsRouter.post(
  "/",
  reviewSubmitLimiter,
  validateBody(createReviewSchema),
  asyncHandler(createReviewController)
);
