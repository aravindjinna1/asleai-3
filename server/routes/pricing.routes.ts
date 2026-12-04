import { Router } from "express";
import {
  getPublicPricingController,
  streamPublicPricingController,
  validateCouponController
} from "../controllers/pricing.controller";
import { validateBody } from "../middleware/validate.middleware";
import { validateCouponSchema } from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const pricingRouter = Router();

pricingRouter.get("/", asyncHandler(getPublicPricingController));
pricingRouter.get("/stream", asyncHandler(streamPublicPricingController));
pricingRouter.post(
  "/validate-coupon",
  validateBody(validateCouponSchema),
  asyncHandler(validateCouponController)
);
