import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import { getIO } from "../socket/io.js";

export const findOrCreateConversation = async (senderId, receiverId) => {
  const sortedIds = [senderId.toString(), receiverId.toString()].sort();
  const participantsKey = sortedIds.join(":");

  let conversation = await Conversation.findOne({
    $or: [
      { participantsKey },
      { participants: { $all: [senderId, receiverId], $size: 2 } },
    ],
  });

  if (conversation) {
    if (!conversation.participantsKey) {
      conversation.participantsKey = participantsKey;
      await conversation.save().catch(() => {});
    }
    return { conversation, created: false };
  }

  try {
    conversation = await Conversation.create({
      participants: sortedIds,
      participantsKey,
    });
    return { conversation, created: true };
  } catch (error) {
    if (error.code === 11000) {
      conversation = await Conversation.findOne({ participantsKey });
      return { conversation, created: false };
    }
    throw error;
  }
};

export const createConversation = async (req, res) => {
  try {
    const { receiverId } = req.body;
    const senderId = req.user._id;

    if (!receiverId) {
      return res.status(400).json({
        message: "receiverId is required",
      });
    }

    const { conversation, created } = await findOrCreateConversation(
      senderId,
      receiverId,
    );

    const populatedConversation = await Conversation.findById(
      conversation._id,
    ).populate("participants", "username email profilePic publicKey");

    res.status(created ? 201 : 200).json(populatedConversation);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Server Error",
    });
  }
};

export const getMyConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find({
      participants: req.user._id,
    })
      .populate("participants", "username email profilePic publicKey")
      .populate(
        "lastMessage",
        "encryptedContent encryptedKeys iv senderId createdAt readBy",
      )
      .sort({ updatedAt: -1 })
      .lean();

    const conversationIds = conversations.map((c) => c._id);

    const unreadCounts =
      conversationIds.length > 0
        ? await Message.aggregate([
            {
              $match: {
                conversationId: { $in: conversationIds },
                senderId: { $ne: req.user._id },
                readBy: { $ne: req.user._id },
              },
            },
            {
              $group: {
                _id: "$conversationId",
                count: { $sum: 1 },
              },
            },
          ])
        : [];

    const unreadMap = new Map(
      unreadCounts.map((item) => [item._id.toString(), item.count]),
    );

    const conversationsWithUnread = conversations.map((conversation) => ({
      ...conversation,
      unreadCount: unreadMap.get(conversation._id.toString()) || 0,
    }));

    res.status(200).json(conversationsWithUnread);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Server Error",
    });
  }
};

export const markConversationAsRead = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user._id;

    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      return res.status(404).json({
        message: "Conversation not found",
      });
    }

    const isParticipant = conversation.participants.some(
      (participant) => participant.toString() === userId.toString(),
    );

    if (!isParticipant) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const result = await Message.updateMany(
      {
        conversationId,
        senderId: { $ne: userId },
        readBy: { $ne: userId },
      },
      {
        $addToSet: { readBy: userId },
      },
    );

    const io = getIO();
    const userIdStr = userId.toString();

    if (result.modifiedCount > 0) {
      conversation.participants.forEach((participantId) => {
        const participantStr = participantId.toString();
        if (participantStr !== userIdStr) {
          io.to(participantStr).emit("messageRead", {
            conversationId,
            readBy: userIdStr,
          });
        }
      });
    }

    io.to(userIdStr).emit("unreadCountUpdated", {
      conversationId,
      unreadCount: 0,
    });

    res.status(200).json({
      success: true,
      conversationId,
      unreadCount: 0,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Server Error",
    });
  }
};
