import { Router } from "express";
import {
  adminCreateCouponController,
  adminCreateDesktopReleaseController,
  adminCreatePaymentController,
  adminCreatePricingController,
  adminCreateSubscriptionController,
  adminDeleteCouponController,
  adminDeleteDesktopReleaseController,
  adminDeletePricingController,
  adminDeleteReviewController,
  adminDownloadInvoiceController,
  adminGetConfigController,
  adminGetUserDetailController,
  adminListActivityController,
  adminListDesktopReleasesController,
  adminListPaymentsController,
  adminListPricingController,
  adminListReviewsController,
  adminListSubscriptionsController,
  adminListUsersController,
  adminOverviewController,
  adminRefundPaymentController,
  adminSetLatestDesktopReleaseController,
  adminTestWebhookController,
  adminUpdateConfigController,
  adminUpdateCouponController,
  adminUpdateDesktopReleaseController,
  adminUpdatePricingController,
  adminUpdateReviewStatusController,
  adminUpdateSubscriptionController,
  adminUpdateUserBetaController,
  adminUpdateUserRoleController,
  adminUpdateUserStatusController
} from "../controllers/admin.controller";
import { requireAdmin, requireAuth } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import {
  adminCouponInputSchema,
  adminCouponUpdateSchema,
  adminCreatePaymentSchema,
  adminCreateSubscriptionSchema,
  adminPricingCardInputSchema,
  adminPricingCardUpdateSchema,
  adminProductConfigUpdateSchema,
  adminRefundSchema,
  adminReviewStatusSchema,
  adminSubscriptionUpdateSchema,
  adminUserBetaSchema,
  adminUserRoleSchema,
  adminUserStatusSchema,
  desktopReleaseSchema,
  desktopReleaseUpdateSchema
} from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get("/overview", asyncHandler(adminOverviewController));
adminRouter.get("/activity", asyncHandler(adminListActivityController));

adminRouter.get("/users", asyncHandler(adminListUsersController));
adminRouter.get("/users/:id", asyncHandler(adminGetUserDetailController));
adminRouter.patch(
  "/users/:id/status",
  validateBody(adminUserStatusSchema),
  asyncHandler(adminUpdateUserStatusController)
);
adminRouter.patch(
  "/users/:id/role",
  validateBody(adminUserRoleSchema),
  asyncHandler(adminUpdateUserRoleController)
);
adminRouter.patch(
  "/users/:id/beta",
  validateBody(adminUserBetaSchema),
  asyncHandler(adminUpdateUserBetaController)
);

adminRouter.get("/pricing", asyncHandler(adminListPricingController));
adminRouter.post(
  "/pricing",
  validateBody(adminPricingCardInputSchema),
  asyncHandler(adminCreatePricingController)
);
adminRouter.patch(
  "/pricing/:id",
  validateBody(adminPricingCardUpdateSchema),
  asyncHandler(adminUpdatePricingController)
);
adminRouter.delete("/pricing/:id", asyncHandler(adminDeletePricingController));

adminRouter.post(
  "/coupons",
  validateBody(adminCouponInputSchema),
  asyncHandler(adminCreateCouponController)
);
adminRouter.patch(
  "/coupons/:id",
  validateBody(adminCouponUpdateSchema),
  asyncHandler(adminUpdateCouponController)
);
adminRouter.delete("/coupons/:id", asyncHandler(adminDeleteCouponController));

adminRouter.get("/subscriptions", asyncHandler(adminListSubscriptionsController));
adminRouter.post(
  "/subscriptions",
  validateBody(adminCreateSubscriptionSchema),
  asyncHandler(adminCreateSubscriptionController)
);
adminRouter.patch(
  "/subscriptions/:id",
  validateBody(adminSubscriptionUpdateSchema),
  asyncHandler(adminUpdateSubscriptionController)
);

adminRouter.get("/payments", asyncHandler(adminListPaymentsController));
adminRouter.post(
  "/payments",
  validateBody(adminCreatePaymentSchema),
  asyncHandler(adminCreatePaymentController)
);
adminRouter.post(
  "/payments/:id/refund",
  validateBody(adminRefundSchema),
  asyncHandler(adminRefundPaymentController)
);
adminRouter.get("/payments/:id/invoice", asyncHandler(adminDownloadInvoiceController));
adminRouter.post("/webhooks/test", asyncHandler(adminTestWebhookController));

adminRouter.get("/config", asyncHandler(adminGetConfigController));
adminRouter.patch(
  "/config",
  validateBody(adminProductConfigUpdateSchema),
  asyncHandler(adminUpdateConfigController)
);

adminRouter.get("/desktop-releases", asyncHandler(adminListDesktopReleasesController));
adminRouter.post(
  "/desktop-releases",
  validateBody(desktopReleaseSchema),
  asyncHandler(adminCreateDesktopReleaseController)
);
adminRouter.patch(
  "/desktop-releases/:id",
  validateBody(desktopReleaseUpdateSchema),
  asyncHandler(adminUpdateDesktopReleaseController)
);
adminRouter.post(
  "/desktop-releases/:id/set-latest",
  asyncHandler(adminSetLatestDesktopReleaseController)
);
adminRouter.delete("/desktop-releases/:id", asyncHandler(adminDeleteDesktopReleaseController));

adminRouter.get("/reviews", asyncHandler(adminListReviewsController));
adminRouter.patch(
  "/reviews/:id/status",
  validateBody(adminReviewStatusSchema),
  asyncHandler(adminUpdateReviewStatusController)
);
adminRouter.delete("/reviews/:id", asyncHandler(adminDeleteReviewController));

