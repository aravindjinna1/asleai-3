import { Router } from "express";
import { createContactController } from "../controllers/contact.controller";
import { contactSubmitLimiter } from "../middleware/rateLimit.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { createContactSchema } from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const contactRouter = Router();

contactRouter.post(
  "/",
  contactSubmitLimiter,
  validateBody(createContactSchema),
  asyncHandler(createContactController)
);
