import { Router } from "express";

import { SendChatMessageZodSchema } from "./chat.validation";
import { ChatController } from "./chat.controller";
import { validateRequest } from "../../middleware/validateReques";


const router = Router();

router.post(
  "/",
  validateRequest(SendChatMessageZodSchema),
  ChatController.sendMessage,
);

export const ChatRoutes = router;