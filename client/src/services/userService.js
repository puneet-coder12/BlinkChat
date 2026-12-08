import axiosInstance from "../lib/axios";

export const searchUsers = async (query, signal) => {
  const response = await axiosInstance.get("/users/search", {
    params: { q: query.trim() },
    signal,
  });

  return response.data;
};