import { Router } from "express";
import {
  firebaseConfigController,
  forgotPasswordController,
  googleAuthController,
  loginController,
  logoutController,
  meController,
  refreshController,
  registerController,
  resetPasswordController,
  verifyResetTokenController
} from "../controllers/auth.controller";
import { authEndpointLimiter } from "../middleware/rateLimit.middleware";
import { validateBody } from "../middleware/validate.middleware";
import {
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema
} from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const authRouter = Router();

authRouter.get("/me", asyncHandler(meController));
authRouter.post(
  "/register",
  authEndpointLimiter,
  validateBody(registerSchema),
  asyncHandler(registerController)
);
authRouter.post(
  "/login",
  authEndpointLimiter,
  validateBody(loginSchema),
  asyncHandler(loginController)
);
authRouter.get("/firebase-config", asyncHandler(firebaseConfigController));
authRouter.post(
  "/google",
  authEndpointLimiter,
  validateBody(googleAuthSchema),
  asyncHandler(googleAuthController)
);
authRouter.post("/refresh", asyncHandler(refreshController));
authRouter.post("/logout", asyncHandler(logoutController));
authRouter.post(
  "/forgot-password",
  authEndpointLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(forgotPasswordController)
);
authRouter.get("/verify-reset-token", asyncHandler(verifyResetTokenController));
authRouter.post(
  "/reset-password",
  authEndpointLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(resetPasswordController)
);
