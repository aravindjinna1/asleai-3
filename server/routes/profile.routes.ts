import { Router } from "express";
import {
  changeProfilePasswordController,
  downloadOwnInvoiceController,
  getProfileDashboardController,
  updateProfileAccountController,
  updateProfileSubscriptionController
} from "../controllers/profile.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import {
  changeProfilePasswordSchema,
  updateProfileAccountSchema,
  updateProfileSubscriptionSchema
} from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const profileRouter = Router();

profileRouter.use(requireAuth);

profileRouter.get("/", asyncHandler(getProfileDashboardController));
profileRouter.patch(
  "/account",
  validateBody(updateProfileAccountSchema),
  asyncHandler(updateProfileAccountController)
);
profileRouter.post(
  "/password",
  validateBody(changeProfilePasswordSchema),
  asyncHandler(changeProfilePasswordController)
);
profileRouter.patch(
  "/subscription",
  validateBody(updateProfileSubscriptionSchema),
  asyncHandler(updateProfileSubscriptionController)
);
profileRouter.get("/payments/:id/invoice", asyncHandler(downloadOwnInvoiceController));
