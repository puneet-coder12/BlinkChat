import { useEffect, useRef, useState } from "react";

import { decryptConversationMessage } from "../hooks/useEncryption";
import { useAuth } from "../context/AuthContext";
function MessageList({ messages }) {
  const messagesEndRef = useRef(null);
  const { user } = useAuth();

  const [decryptedMessages, setDecryptedMessages] = useState({});

  useEffect(() => {
    if (!user) return;
    const decryptAllMessages = async () => {
      const decrypted = {};

      for (const message of messages) {
        try {
          const text = await decryptConversationMessage(message, user._id);

          decrypted[message._id] = text;
        } catch (error) {
          console.error("Failed to decrypt message:", error);

          decrypted[message._id] = "[Unable to decrypt]";
        }
      }

      setDecryptedMessages(decrypted);
    };

    decryptAllMessages();
  }, [messages, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages]);

  return (
    <div className="flex flex-col gap-1 px-1 sm:px-2">
      {messages.map((message) => {
        const senderId =
          typeof message.senderId === "string"
            ? message.senderId
            : message.senderId._id;

        const isMe = senderId === user?._id;

        return (
          <div
            key={message._id}
            className={`flex mb-1.5 ${isMe ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`px-3.5 py-2 rounded-2xl max-w-[82%] sm:max-w-[75%] md:max-w-[68%] lg:max-w-md min-w-0 ${
                isMe
                  ? "bg-blue-500 text-white"
                  : "bg-gray-200 text-slate-900"
              }`}
            >
              <p className="text-sm sm:text-[15px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {decryptedMessages[message._id] || "Decrypting..."}
              </p>

              <p className="text-[11px] mt-1 opacity-75 text-right flex items-center justify-end gap-1">
                <span>
                  {new Date(message.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                {isMe && (
                  <span>
                    {message.readBy?.some((id) => id !== senderId)
                      ? "✓✓"
                      : "✓"}
                  </span>
                )}
              </p>
            </div>
          </div>
        );
      })}

      <div ref={messagesEndRef}></div>
    </div>
  );
}

export default MessageList;
