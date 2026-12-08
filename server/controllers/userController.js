import User from "../models/User.js";

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const searchUsers = async (req, res) => {
  try {
    const keyword = (req.query.q || "").trim();

    if (!keyword) {
      return res.status(200).json([]);
    }

    const escapedKeyword = escapeRegex(keyword);

    const users = await User.find({
      _id: { $ne: req.user._id },
      username: {
        $regex: escapedKeyword,
        $options: "i",
      },
    })
      .select("_id username profilePic")
      .limit(20);

    res.status(200).json(users);
  } catch (error) {
    console.error("Search users error:", error.message);
    res.status(500).json({
      message: "Server Error",
    });
  }
};