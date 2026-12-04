import { Router } from "express";
import {
  activateTrialController,
  createOrderController,
  getPaymentConfigController,
  verifyPaymentController
} from "../controllers/payments.controller";
import { validateBody } from "../middleware/validate.middleware";
import {
  activateTrialSchema,
  createOrderSchema,
  verifyPaymentSchema
} from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const paymentsRouter = Router();

paymentsRouter.get("/payments/config", asyncHandler(getPaymentConfigController));
paymentsRouter.post(
  "/create-order",
  validateBody(createOrderSchema),
  asyncHandler(createOrderController)
);
paymentsRouter.post(
  "/verify-payment",
  validateBody(verifyPaymentSchema),
  asyncHandler(verifyPaymentController)
);
paymentsRouter.post(
  "/payments/activate-trial",
  validateBody(activateTrialSchema),
  asyncHandler(activateTrialController)
);
