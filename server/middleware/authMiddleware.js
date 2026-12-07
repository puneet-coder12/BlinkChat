import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";

const extractToken = (req) => {
  if (req.cookies?.token) {
    return req.cookies.token;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }

  return null;
};

export const protect = async (
  req,
  res,
  next
) => {
  try {
    const token = extractToken(req);

    if (!token) {
      return res.status(401).json({
        message: "Authentication token missing",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        message: "Server configuration error",
      });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    const user = await User.findById(
      decoded.userId
    ).select("-password");

    if (!user) {
      return res.status(401).json({
        message: "User not found",
      });
    }

    req.user = user;

    next();
  } catch (error) {
    console.error("Auth middleware error:", error.message);

    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        message: "Token expired",
      });
    }

    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({
        message: "Invalid token",
      });
    }

    if (
      mongoose.connection.readyState !== 1 ||
      error.name === "MongooseServerSelectionError"
    ) {
      return res.status(503).json({
        message: "Database connection unavailable",
      });
    }

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};