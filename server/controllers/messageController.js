import Message from "../models/Message.js";
import Conversation from "../models/Conversation.js";
import { findOrCreateConversation } from "./conversationController.js";
import { getIO } from "../socket/io.js";

export const sendMessage = async (req, res) => {
  try {
    const {
      conversationId,
      receiverId,
      encryptedContent,
      encryptedKeys,
      iv,
    } = req.body;

    let conversation = null;

    if (conversationId) {
      conversation = await Conversation.findById(conversationId);
    } else if (receiverId) {
      ({ conversation } = await findOrCreateConversation(
        req.user._id,
        receiverId
      ));
    }

    if (!conversation) {
      return res.status(404).json({
        message: "Conversation not found",
      });
    }

    // Authorization
    const isParticipant = conversation.participants.some(
      (participant) =>
        participant.toString() === req.user._id.toString()
    );

    if (!isParticipant) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const isFirstMessage = !conversation.lastMessage;
    const targetConversationId = conversation._id.toString();

    const message = await Message.create({
      conversationId: conversation._id,
      senderId: req.user._id,
      encryptedContent,
      encryptedKeys,
      iv,
      readBy: [req.user._id],
    });

    conversation.lastMessage = message._id;
    conversation.updatedAt = new Date();

    await conversation.save();

    const populatedMessage = await Message.findById(
      message._id
    ).populate(
      "senderId",
      "_id username publicKey profilePic"
    );

    const io = getIO();

    if (isFirstMessage) {
      const populatedConversation = await Conversation.findById(
        conversation._id
      )
        .populate("participants", "username email profilePic publicKey")
        .populate(
          "lastMessage",
          "encryptedContent encryptedKeys iv senderId createdAt readBy"
        )
        .lean();

      conversation.participants.forEach((participantId) => {
        const participantStr = participantId.toString();
        const isSender = participantStr === req.user._id.toString();

        io.to(participantStr).emit("newConversation", {
          ...populatedConversation,
          unreadCount: isSender ? 0 : 1,
        });
      });
    }

    io.to(targetConversationId).emit(
      "receive_message",
      populatedMessage
    );

    conversation.participants.forEach((participantId) => {
      io.to(participantId.toString()).emit("newMessage", populatedMessage);
    });

    res.status(201).json(populatedMessage);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Server Error",
    });
  }
};

export const getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;

    // Check conversation exists
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      return res.status(404).json({
        message: "Conversation not found",
      });
    }

    // Authorization
    const isParticipant = conversation.participants.some(
      (participant) =>
        participant.toString() === req.user._id.toString()
    );

    if (!isParticipant) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const messages = await Message.find({
      conversationId,
    })
      .populate(
        "senderId",
        "_id username publicKey"
      )
      .sort({
        createdAt: 1,
      });

    res.status(200).json(messages);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Server Error",
    });
  }
};