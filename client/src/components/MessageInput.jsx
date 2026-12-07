import { useRef, useState } from "react";
import { sendMessage } from "../services/messageService";
import { encryptForConversation } from "../hooks/useEncryption";
import { useAuth } from "../context/AuthContext";

function MessageInput({ selectedConversation, setMessages }) {
  const { user } = useAuth();
  const [content, setContent] = useState("");
  const [isSending, setIsSending] = useState(false);
  const sendingRef = useRef(false);

  const handleSend = async () => {
    if (sendingRef.current || !content.trim() || !selectedConversation) return;

    sendingRef.current = true;
    setIsSending(true);

    try {
      const encrypted = await encryptForConversation(
        content,
        selectedConversation,
        user._id
      );

      const message = await sendMessage({
        conversationId: selectedConversation._id,
        ...encrypted,
      });

      // Avoid duplicating if the Socket.IO receive_message event arrived before the HTTP response
      setMessages((prev) => {
        if (prev.some((m) => m._id === message._id)) {
          return prev;
        }
        return [...prev, message];
      });

      setContent("");
    } catch (error) {
      console.error("Send Message Error:", error);
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="border-t p-4 flex gap-2">
      <textarea
        rows={1}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Type message..."
        className="border p-2 flex-1 resize-none"
      />

      <button
        type="button"
        onClick={handleSend}
        disabled={isSending}
        className="bg-black text-white px-4 rounded disabled:opacity-50"
      >
        Send
      </button>
    </div>
  );
}

export default MessageInput;
