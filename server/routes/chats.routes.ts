import { Router } from "express";
import {
  analyticsChatsController,
  createChatController,
  deleteChatController,
  getChatController,
  listChatsController,
  renameChatController
} from "../controllers/chats.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import { createChatSchema, renameChatSchema } from "../../shared/schemas";
import { asyncHandler } from "../utils/errors";

export const chatsRouter = Router();

chatsRouter.use(requireAuth);
chatsRouter.get("/", asyncHandler(listChatsController));
chatsRouter.get("/analytics", asyncHandler(analyticsChatsController));
chatsRouter.post("/", validateBody(createChatSchema), asyncHandler(createChatController));
chatsRouter.get("/:id", asyncHandler(getChatController));
chatsRouter.patch("/:id", validateBody(renameChatSchema), asyncHandler(renameChatController));
chatsRouter.delete("/:id", asyncHandler(deleteChatController));
