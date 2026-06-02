import React, { useState, useRef } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { REST_API_ENDPOINT } from "../../../config/config";
import { ulid } from "ulid";
import { FaPaperPlane } from "react-icons/fa";
import styles from "./MessageInput.module.css";

const MAX_HISTORY_TURNS = 20;

function MessageInput({
  userId,
  userName,
  isConnected,
  messages,
  onMessageSent,
  onAwaitingReply,
}) {
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const textareaRef = useRef(null);
  const { t } = useTranslation();

  const buildConversationHistory = () =>
    messages.slice(-MAX_HISTORY_TURNS).map((m) => ({
      role: m.role,
      content: m.content,
    }));

  const handleSubmit = async (e) => {
    e.preventDefault();

    const text = message.trim();
    if (!text || !userId || !userName) return;

    if (!isConnected) {
      toast.warn(t("CHAT.ERRORS.NOT_CONNECTED"));
      return;
    }

    const messageId = ulid();
    const timestamp = new Date().toISOString();

    const userTurn = {
      messageId,
      role: "user",
      content: text,
      userName,
      timestamp,
    };

    onMessageSent(userTurn);
    onAwaitingReply(true);
    setMessage("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    const messageData = {
      message: {
        messageId,
        userId,
        userName,
        userMessage: text,
        timestamp,
        conversationHistory: buildConversationHistory(),
      },
    };

    setIsSending(true);
    try {
      await axios.post(REST_API_ENDPOINT, messageData, {
        headers: { "Content-Type": "application/json" },
        timeout: 15000,
      });
    } catch (error) {
      onAwaitingReply(false);
      const status = error.response?.status;
      const detail =
        status === 403
          ? t("CHAT.ERRORS.RATE_LIMIT")
          : t("CHAT.ERRORS.SEND_FAILED");
      console.error("[ERROR] Error sending message:", error);
      toast.error(detail);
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

  const disabled = !isConnected || isSending || !userId || !userName;

  return (
    <form onSubmit={handleSubmit} className={styles.messageInputForm}>
      <div className={styles.inputRow}>
        <textarea
          ref={textareaRef}
          value={message}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          placeholder={
            isConnected
              ? t("CHAT.INPUT.PLACEHOLDER")
              : t("CHAT.INPUT.PLACEHOLDER_DISCONNECTED")
          }
          className={styles.messageInput}
          disabled={disabled}
          maxLength={500}
          rows={1}
          aria-label={t("CHAT.INPUT.PLACEHOLDER")}
        />
        <button
          type="submit"
          className={styles.sendButton}
          disabled={disabled || message.trim() === ""}
          aria-label={t("CHAT.INPUT.SEND")}
        >
          <FaPaperPlane />
        </button>
      </div>
      <p className={styles.hint}>{t("CHAT.INPUT.DISCLAIMER_HINT")}</p>
    </form>
  );
}

export default MessageInput;
