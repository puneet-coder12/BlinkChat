import jwt from "jsonwebtoken";
import { parseCookie } from "cookie";

import User from "../models/User.js";

const extractSocketToken = (socket) => {
  const cookies = parseCookie(socket.handshake.headers.cookie || "");
  if (cookies.token) {
    return cookies.token;
  }

  if (socket.handshake.auth?.token) {
    return socket.handshake.auth.token;
  }

  const authHeader = socket.handshake.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }

  return null;
};

const socketAuth = async (socket, next) => {
  try {
    const token = extractSocketToken(socket);

    if (!token) {
      return next(new Error("Authentication required"));
    }

    // Verify JWT
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Load user
    const user = await User.findById(decoded.userId).select("-password");

    if (!user) {
      return next(new Error("User not found"));
    }

    // Attach authenticated user to socket
    socket.user = user;

    next();
  } catch (error) {
    console.error("Socket auth error:", error.message);

    if (error.name === "TokenExpiredError") {
      return next(new Error("Token expired"));
    }

    if (error.name === "JsonWebTokenError") {
      return next(new Error("Invalid token"));
    }

    next(new Error("Unauthorized"));
  }
};

export default socketAuth;
