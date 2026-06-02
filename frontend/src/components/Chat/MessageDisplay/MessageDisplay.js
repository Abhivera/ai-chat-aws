import React, { useEffect, useRef } from "react";
import moment from "moment";
import { useTranslation } from "react-i18next";
import styles from "./MessageDisplay.module.css";

function MessageDisplay({ messages, isConnected, isAwaitingReply }) {
  const messageListRef = useRef(null);
  const { t } = useTranslation();

  useEffect(() => {
    if (messageListRef.current) {
      messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
    }
  }, [messages, isAwaitingReply]);

  return (
    <div className={styles.messageList} ref={messageListRef}>
      {messages.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>{t("CHAT.EMPTY.TITLE")}</p>
          <p className={styles.emptyHint}>
            {isConnected ? t("CHAT.EMPTY.HINT_READY") : t("CHAT.EMPTY.HINT_WAIT")}
          </p>
        </div>
      ) : (
        <>
          {messages.map((item) => (
            <MessageItem key={item.messageId} message={item} />
          ))}
          {isAwaitingReply && (
            <div className={`${styles.messageItem} ${styles.assistantMessage}`}>
              <div className={styles.messageMeta}>
                <span className={styles.userName}>{t("CHAT.INSTRUCTOR_NAME")}</span>
              </div>
              <div className={styles.typingIndicator}>{t("CHAT.TYPING")}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function MessageItem({ message }) {
  const { t } = useTranslation();
  const isUser = message.role === "user";
  const displayName = isUser
    ? message.userName || "You"
    : t("CHAT.INSTRUCTOR_NAME");

  return (
    <div
      className={`${styles.messageItem} ${
        isUser ? styles.userMessage : styles.assistantMessage
      }`}
    >
      <div className={styles.messageMeta}>
        <span className={styles.userName}>{displayName}</span>
        <span className={styles.messageTimestamp}>
          {moment(message.timestamp).format("h:mm A")}
        </span>
      </div>
      <div className={styles.messageContent}>{message.content}</div>
      {!isUser && message.modelId && (
        <span className={styles.modelTag} title={message.modelId}>
          {formatModelLabel(message.modelId)}
        </span>
      )}
    </div>
  );
}

function formatModelLabel(modelId) {
  if (!modelId) return "";
  if (modelId.includes("haiku")) return "Claude Haiku";
  if (modelId.includes("nova")) return "Amazon Nova";
  if (modelId.includes("titan")) return "Amazon Titan";
  if (modelId.includes("llama")) return "Llama";
  const part = modelId.split("/").pop() || modelId;
  return part.length > 24 ? `${part.slice(0, 22)}…` : part;
}

export default MessageDisplay;
