import { useState, useEffect, useRef, useCallback } from "react";
import socket from "../socket";

import Sidebar from "../components/Sidebar";
import ChatWindow from "../components/ChatWindow";
import { useAuth } from "../context/AuthContext";
import {
  getConversations,
  markConversationAsRead,
} from "../services/conversationService";
import { useNavigate } from "react-router-dom";

function Chat() {
  const [selectedConversation, setSelectedConversation] = useState(null);
  const navigate = useNavigate();

  const { user, logout } = useAuth();
  const [onlineUsers, setOnlineUsers] = useState([]);

  const [conversations, setConversations] = useState([]);
  const selectedConversationIdRef = useRef(null);
  const userIdRef = useRef(null);
  const conversationIdsRef = useRef(new Set());
  const processedMessageIdsRef = useRef(new Set());
  const hasFetchedInitialRef = useRef(false);

  useEffect(() => {
    conversationIdsRef.current = new Set(conversations.map((c) => c._id));
  }, [conversations]);

  useEffect(() => {
    selectedConversationIdRef.current = selectedConversation?._id || null;
  }, [selectedConversation]);

  useEffect(() => {
    userIdRef.current = user?._id || null;
  }, [user]);

  const fetchConversations = useCallback(async () => {
    try {
      const data = await getConversations();
      setConversations(data);
    } catch (err) {
      console.log(err);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const loadInitialConversations = async () => {
      try {
        const data = await getConversations();
        if (active) {
          setConversations(data);
        }
      } catch (err) {
        console.log(err);
      }
    };

    loadInitialConversations();
    hasFetchedInitialRef.current = true;

    return () => {
      active = false;
    };
  }, []);

  const handleSelectConversation = useCallback((conversation) => {
    setSelectedConversation(conversation);

    if (!conversation?._id) return;

    setConversations((prev) =>
      prev.map((c) =>
        c._id === conversation._id ? { ...c, unreadCount: 0 } : c,
      ),
    );

    markConversationAsRead(conversation._id).catch((err) => {
      console.error("Failed to mark conversation as read:", err);
    });
  }, []);

  useEffect(() => {
    const handleOnlineUsers = (users) => {
      setOnlineUsers(users);
    };

    const handleNewConversation = (conversation) => {
      if (!conversation?._id) return;

      const lastMsg = conversation.lastMessage;
      const lastMsgSenderId =
        typeof lastMsg?.senderId === "string"
          ? lastMsg.senderId
          : lastMsg?.senderId?._id;
      const isFromMe = lastMsgSenderId === userIdRef.current;
      const isViewingConversation =
        selectedConversationIdRef.current === conversation._id;

      if (lastMsg?._id) {
        processedMessageIdsRef.current.add(lastMsg._id);
      }

      if (!isFromMe && isViewingConversation) {
        markConversationAsRead(conversation._id).catch((err) => {
          console.error("Failed to mark new active conversation as read:", err);
        });
      }

      conversationIdsRef.current.add(conversation._id);

      setConversations((prev) => {
        const existing = prev.find((c) => c._id === conversation._id);
        const remaining = prev.filter((c) => c._id !== conversation._id);

        if (existing) {
          return [
            {
              ...existing,
              ...conversation,
              unreadCount: isViewingConversation
                ? 0
                : existing.unreadCount || conversation.unreadCount || 0,
            },
            ...remaining,
          ];
        }

        return [
          {
            ...conversation,
            unreadCount: isViewingConversation
              ? 0
              : conversation.unreadCount || 0,
          },
          ...remaining,
        ];
      });
    };

    const handleNewMessage = (message) => {
      const senderId =
        typeof message.senderId === "string"
          ? message.senderId
          : message.senderId?._id;
      const isFromMe = senderId === userIdRef.current;
      const isViewingConversation =
        selectedConversationIdRef.current === message.conversationId;

      if (!isFromMe && isViewingConversation) {
        markConversationAsRead(message.conversationId).catch((err) => {
          console.error("Failed to mark active conversation as read:", err);
        });
      }

      if (!conversationIdsRef.current.has(message.conversationId)) {
        fetchConversations();
        return;
      }

      setConversations((prev) => {
        const existingIndex = prev.findIndex(
          (c) => c._id === message.conversationId,
        );

        if (existingIndex === -1) {
          return prev;
        }

        const existing = prev[existingIndex];
        let nextUnreadCount = existing.unreadCount || 0;

        if (!isFromMe) {
          if (isViewingConversation) {
            nextUnreadCount = 0;
          } else if (!processedMessageIdsRef.current.has(message._id)) {
            processedMessageIdsRef.current.add(message._id);
            nextUnreadCount += 1;
          }
        }

        const updatedConversation = {
          ...existing,
          lastMessage: message,
          updatedAt: message.createdAt || new Date().toISOString(),
          unreadCount: nextUnreadCount,
        };

        const remaining = prev.filter((c) => c._id !== message.conversationId);
        return [updatedConversation, ...remaining];
      });
    };

    const handleUnreadCountUpdated = ({ conversationId, unreadCount }) => {
      setConversations((prev) =>
        prev.map((c) =>
          c._id === conversationId ? { ...c, unreadCount } : c,
        ),
      );
    };

    const handleReconnect = () => {
      if (hasFetchedInitialRef.current) {
        fetchConversations();
      }
    };

    socket.on("online_users", handleOnlineUsers);
    socket.on("newConversation", handleNewConversation);
    socket.on("newMessage", handleNewMessage);
    socket.on("unreadCountUpdated", handleUnreadCountUpdated);
    socket.on("connect", handleReconnect);

    return () => {
      socket.off("online_users", handleOnlineUsers);
      socket.off("newConversation", handleNewConversation);
      socket.off("newMessage", handleNewMessage);
      socket.off("unreadCountUpdated", handleUnreadCountUpdated);
      socket.off("connect", handleReconnect);
    };
  }, [fetchConversations]);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="h-[100dvh] w-full flex overflow-hidden relative bg-slate-900">
      <div
        className={`${
          selectedConversation ? "hidden md:flex" : "flex"
        } w-full md:w-72 lg:w-80 xl:w-96 shrink-0 h-full min-w-0`}
      >
        <Sidebar
          conversations={conversations}
          setConversations={setConversations}
          onlineUsers={onlineUsers}
          selectedConversation={selectedConversation}
          setSelectedConversation={handleSelectConversation}
          onLogout={handleLogout}
        />
      </div>

      <div
        className={`${
          selectedConversation ? "flex" : "hidden md:flex"
        } flex-1 min-w-0 h-full`}
      >
        <ChatWindow
          selectedConversation={selectedConversation}
          conversations={conversations}
          setConversations={setConversations}
          onBack={() => setSelectedConversation(null)}
        />
      </div>
    </div>
  );
}

export default Chat;
