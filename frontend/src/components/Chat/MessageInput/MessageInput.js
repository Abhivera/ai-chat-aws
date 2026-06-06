import React, { useState, useRef } from "react";
import { toast } from "react-toastify";
import Picker from "@emoji-mart/react";
import data from "@emoji-mart/data";
import { FaPaperPlane } from "react-icons/fa";
import { ulid } from "ulid";
import { graphqlClient } from "../../../lib/graphqlClient";
import styles from "./MessageInput.module.css";

const SEND_MESSAGE = `
  mutation SendMessage($input: SendMessageInput!) {
    sendMessage(input: $input) {
      messageId
      conversationId
      senderId
      senderName
      content
      type
      timestamp
      status
      readBy
    }
  }
`;

function MessageInput({
  conversationId,
  currentUser,
  isConnected,
  onMessageSent,
  onMessageConfirmed,
}) {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const textareaRef = useRef(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const text = message.trim();
    if (!text || !conversationId || !currentUser) return;

    if (!isConnected) {
      toast.warn("Not connected — message may be delayed");
    }

    const optimistic = {
      messageId: ulid(),
      conversationId,
      senderId: currentUser.userId,
      senderName: currentUser.displayName,
      content: text,
      type: "text",
      timestamp: new Date().toISOString(),
      status: "sending",
      readBy: [currentUser.userId],
    };

    onMessageSent(optimistic);
    setMessage("");
    setShowEmoji(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    setIsSending(true);
    try {
      const result = await graphqlClient(SEND_MESSAGE, {
        input: { conversationId, content: text },
      });
      onMessageConfirmed?.(optimistic.messageId, result.sendMessage);
    } catch (error) {
      console.error("[sendMessage]", error);
      toast.error("Failed to send message");
      onMessageConfirmed?.(optimistic.messageId, {
        ...optimistic,
        status: "failed",
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleInput = (e) => {
    setMessage(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const onEmojiSelect = (emoji) => {
    setMessage((prev) => prev + (emoji.native || ""));
  };

  const disabled = !conversationId || isSending || !currentUser;

  return (
    <form onSubmit={handleSubmit} className={styles.messageInputForm}>
      {showEmoji && (
        <div className={styles.emojiPicker}>
          <Picker data={data} onEmojiSelect={onEmojiSelect} theme="dark" />
        </div>
      )}
      <div className={styles.inputRow}>
        <button
          type="button"
          className={styles.emojiBtn}
          onClick={() => setShowEmoji((v) => !v)}
          disabled={disabled}
          aria-label="Emoji picker"
        >
          😊
        </button>
        <textarea
          ref={textareaRef}
          value={message}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          placeholder={conversationId ? "Type a message…" : "Select a conversation"}
          className={styles.messageInput}
          disabled={disabled}
          maxLength={2000}
          rows={1}
        />
        <button
          type="submit"
          className={styles.sendButton}
          disabled={disabled || message.trim() === ""}
          aria-label="Send"
        >
          <FaPaperPlane />
        </button>
      </div>
    </form>
  );
}

export default MessageInput;
