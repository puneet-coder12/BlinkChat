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
    <div className="flex items-end gap-2 w-full">
      <textarea
        rows={1}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Type message..."
        className="border border-slate-300 rounded-xl px-3 py-2.5 text-sm sm:text-base flex-1 min-w-0 max-h-32 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
      />

      <button
        type="button"
        onClick={handleSend}
        disabled={isSending}
        className="bg-black hover:bg-slate-800 active:bg-slate-900 text-white px-4 py-2.5 min-h-[42px] rounded-xl text-sm font-medium shrink-0 disabled:opacity-50 transition"
      >
        Send
      </button>
    </div>
  );
}

export default MessageInput;
