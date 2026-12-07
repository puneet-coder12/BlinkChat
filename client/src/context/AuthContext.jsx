import { createContext, useContext, useEffect, useRef, useState } from "react";

import { logoutUser } from "../services/authServices";
import socket from "../socket";
import axiosInstance from "../lib/axios";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);

  const [loading, setLoading] = useState(true);
  const disconnectTimerRef = useRef(null);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data } = await axiosInstance.get("/auth/me");

        setUser(data.user);
      } catch (error) {
        if (error.response?.status === 401) {
          localStorage.removeItem("token");
        }
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  useEffect(() => {
    if (disconnectTimerRef.current) {
      clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }

    if (user?._id) {
      if (!socket.active && !socket.connected) {
        socket.connect();
      }
    } else if (socket.active || socket.connected) {
      socket.disconnect();
    }

    return () => {
      // Defer disconnect so React StrictMode's immediate remount does not abort an in-flight WebSocket handshake.
      disconnectTimerRef.current = setTimeout(() => {
        if (socket.active || socket.connected) {
          socket.disconnect();
        }
      }, 0);
    };
  }, [user?._id]);

  const logout = async () => {
  try {
    await logoutUser();
  } catch (error) {
    console.log(error);
  }

  socket.disconnect();

  localStorage.removeItem("token");
  localStorage.removeItem("userId");
  localStorage.removeItem("username");

  setUser(null);
};

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  return useContext(AuthContext);
};
