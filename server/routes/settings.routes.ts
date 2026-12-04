import { Router } from "express";
import { getSettingsController, saveSettingsController } from "../controllers/settings.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { settingsUpdateSchema } from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const settingsRouter = Router();

settingsRouter.use(requireAuth);
settingsRouter.get("/", asyncHandler(getSettingsController));
settingsRouter.post("/", validateBody(settingsUpdateSchema), asyncHandler(saveSettingsController));
