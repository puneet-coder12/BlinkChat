import express from "express";

import {
  createConversation,
  getMyConversations,
  markConversationAsRead,
} from "../controllers/conversationController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/", protect, createConversation);

router.get("/", protect, getMyConversations);

router.patch("/:conversationId/read", protect, markConversationAsRead);

export default router;