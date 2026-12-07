import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import { createServer } from "http";
import { Server } from "socket.io";
import helmet from "helmet";

import connectDB from "./config/db.js";
// import mongoSanitize from "express-mongo-sanitize";
import mongoSanitize from "@exortek/express-mongo-sanitize";
import authRoutes from "./routes/authRoutes.js";
import conversationRoutes from "./routes/conversationRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import messageRoutes from "./routes/messageRoute.js";

import socketAuth from "./middleware/socketAuth.js";
import Conversation from "./models/Conversation.js";
import { setIO } from "./socket/io.js";

dotenv.config();

const app = express();

// Trust Render/reverse proxy for secure cookies and rate limiting
app.set("trust proxy", 1);

const allowedOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const corsOrigin = (origin, callback) => {
  if (!origin) return callback(null, true);
  const normalized = origin.replace(/\/+$/, "");
  if (allowedOrigins.includes(normalized)) {
    return callback(null, true);
  }
  return callback(new Error(`CORS blocked for origin: ${origin}`));
};

app.use(cookieParser());

app.use(
  helmet({
    crossOriginResourcePolicy: false,
  })
);

app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  })
);

app.use(express.json());
app.use(mongoSanitize());
await connectDB();

app.get("/", (req, res) => {
  res.send("Working");
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages", messageRoutes);

const server = createServer(app);

const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    credentials: true,
  },
});

setIO(io);

// Authenticate every socket
io.use(socketAuth);

const onlineUsers = new Map();

const addOnlineUser = (userId, socketId) => {
  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, new Set());
  }
  onlineUsers.get(userId).add(socketId);
};

const removeOnlineUser = (userId, socketId) => {
  const sockets = onlineUsers.get(userId);
  if (!sockets) return;

  sockets.delete(socketId);
  if (sockets.size === 0) {
    onlineUsers.delete(userId);
  }
};

io.on("connection", (socket) => {
  const userId = socket.user._id.toString();

  console.log(
    `✅ ${socket.user.username} connected (${userId}) [${socket.id}]`
  );

  // Mark user online across active sockets and join personal user room
  addOnlineUser(userId, socket.id);
  socket.join(userId);

  io.emit("online_users", Array.from(onlineUsers.keys()));

  /**
   * Join Conversation
   */
  socket.on("join_conversation", async (conversationId) => {
    try {
      const conversation = await Conversation.findById(conversationId);

      if (!conversation) {
        return socket.emit(
          "socket_error",
          "Conversation not found"
        );
      }

      const isParticipant = conversation.participants.some(
        (participant) =>
          participant.toString() === socket.user._id.toString()
      );

      if (!isParticipant) {
        return socket.emit(
          "socket_error",
          "Access denied"
        );
      }

      socket.join(conversationId);

      console.log(
        `${socket.user.username} joined ${conversationId}`
      );
    } catch (err) {
      console.error(err);

      socket.emit(
        "socket_error",
        "Unable to join conversation"
      );
    }
  });

  /**
   * Send Message
   * (We'll improve this further in the next step)
   */
  // socket.on("send_message", (message) => {
  //   socket
  //     .to(message.conversationId)
  //     .emit("receive_message", message);
  // });

  /**
   * Disconnect
   */
  socket.on("disconnect", (reason) => {
    removeOnlineUser(userId, socket.id);

    io.emit(
      "online_users",
      Array.from(onlineUsers.keys())
    );

    console.log(
      `❌ ${socket.user.username} disconnected (${reason})`
    );
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});