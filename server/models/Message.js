import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },

    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // content: {
    //   type: String,
    //   required: true,
    // },

    encryptedContent: {
      type: String,
      required: true,
    },

   encryptedKeys: {
  sender: {
    type: String,
    required: true,
  },

  receiver: {
    type: String,
    required: true,
  },
},

    iv: {
      type: String,
      required: true,
    },

    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  {
    timestamps: true,
  },
);

messageSchema.index({ conversationId: 1, senderId: 1, readBy: 1 });

const Message = mongoose.model("Message", messageSchema);

export default Message;
