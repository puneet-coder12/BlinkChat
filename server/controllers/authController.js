import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

const isProduction = process.env.NODE_ENV === "production";

const getCookieOptions = () => ({
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000,
});

const generateToken = (user) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign(
    {
      userId: user._id,
      email: user.email,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "7d",
    }
  );
};

const sendToken = (res, user) => {
  const token = generateToken(user);

  res.cookie("token", token, getCookieOptions());

  return token;
};

const isDatabaseError = (error) =>
  mongoose.connection.readyState !== 1 ||
  error?.name === "MongooseServerSelectionError" ||
  error?.name === "MongoNetworkError";

export const register = async (req, res) => {
  try {
    const {
      username,
      email,
      password,
      publicKey,
    } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({
        message: "All fields are required",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).json({
        message: "Email is already registered",
      });
    }

    const existingUsername = await User.findOne({ username: username.trim() });

    if (existingUsername) {
      return res.status(409).json({
        message: "Username is already taken",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      username: username.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      publicKey,
    });

    const token = sendToken(res, user);

    res.status(201).json({
      success: true,
      token,
      user: {
        _id: user._id,
        id: user._id,
        username: user.username,
        email: user.email,
        publicKey: user.publicKey,
        profilePic: user.profilePic,
      },
    });
  } catch (error) {
    console.error("Register error:", error.message);

    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0];
      return res.status(409).json({
        message:
          field === "username"
            ? "Username is already taken"
            : "Email is already registered",
      });
    }

    if (isDatabaseError(error)) {
      return res.status(503).json({
        message: "Database connection unavailable",
      });
    }

    res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });

    if (!user) {
      return res.status(401).json({
        message: "Invalid credentials",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid credentials",
      });
    }

    const token = sendToken(res, user);

    res.status(200).json({
      success: true,
      token,
      user: {
        _id: user._id,
        id: user._id,
        username: user.username,
        email: user.email,
        publicKey: user.publicKey,
        profilePic: user.profilePic,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);

    if (isDatabaseError(error)) {
      return res.status(503).json({
        message: "Database connection unavailable",
      });
    }

    res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const getMe = async (
  req,
  res
) => {
  res.status(200).json({
    success: true,
    user: req.user,
  });
};

export const logout = (req, res) => {
  const { maxAge: _maxAge, ...clearOptions } = getCookieOptions();
  res.clearCookie("token", clearOptions);

  res.status(200).json({
    success: true,
    message: "Logged out",
  });
};