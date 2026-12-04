import { Router } from "express";
import {
  createBookmarkController,
  deleteBookmarkController,
  listBookmarksController,
  quizBookmarksController
} from "../controllers/bookmarks.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { createBookmarkSchema } from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const bookmarksRouter = Router();

bookmarksRouter.use(requireAuth);
bookmarksRouter.get("/", asyncHandler(listBookmarksController));
bookmarksRouter.post("/", validateBody(createBookmarkSchema), asyncHandler(createBookmarkController));
bookmarksRouter.delete("/:id", asyncHandler(deleteBookmarkController));
bookmarksRouter.post("/quiz", asyncHandler(quizBookmarksController));
