import React, { useEffect, useRef } from "react";
import moment from "moment";
import {
  FaCheck,
  FaCheckDouble,
  FaRegClock,
  FaExclamationCircle,
} from "react-icons/fa";
import styles from "./MessageDisplay.module.css";

function StatusIcon({ status }) {
  if (status === "failed") {
    return (
      <FaExclamationCircle
        className={`${styles.statusIcon} ${styles.failed}`}
        title="Failed to send"
        aria-label="Failed to send"
      />
    );
  }
  if (status === "read") {
    return (
      <FaCheckDouble
        className={`${styles.statusIcon} ${styles.read}`}
        title="Read"
        aria-label="Read"
      />
    );
  }
  if (status === "delivered") {
    return (
      <FaCheckDouble
        className={`${styles.statusIcon} ${styles.delivered}`}
        title="Delivered"
        aria-label="Delivered"
      />
    );
  }
  if (status === "sending") {
    return (
      <FaRegClock
        className={`${styles.statusIcon} ${styles.sending}`}
        title="Sending"
        aria-label="Sending"
      />
    );
  }
  return (
    <FaCheck
      className={`${styles.statusIcon} ${styles.sent}`}
      title="Sent"
      aria-label="Sent"
    />
  );
}

function MessageDisplay({ messages, currentUserId, isLoading }) {
  const messageListRef = useRef(null);

  useEffect(() => {
    if (messageListRef.current) {
      messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
    }
  }, [messages]);

  return (
    <div className={styles.messageList} ref={messageListRef}>
      {isLoading && messages.length === 0 ? (
        <div className={styles.emptyState}>
          <p>Loading messages…</p>
        </div>
      ) : messages.length === 0 ? (
        <div className={styles.emptyState}>
          <p className={styles.emptyTitle}>No messages yet</p>
          <p className={styles.emptyHint}>Say hello to start the conversation</p>
        </div>
      ) : (
        messages.map((item) => (
          <MessageItem key={item.messageId} message={item} currentUserId={currentUserId} />
        ))
      )}
    </div>
  );
}

function MessageItem({ message, currentUserId }) {
  const isOwn = message.senderId === currentUserId;

  return (
    <div
      className={`${styles.messageItem} ${
        isOwn ? styles.sentMessage : styles.receivedMessage
      }`}
    >
      {!isOwn && (
        <span className={styles.senderName}>{message.senderName}</span>
      )}
      <div className={styles.bubbleRow}>
        <div className={styles.messageContent}>{message.content}</div>
        <span className={styles.meta}>
          {moment(message.timestamp).format("h:mm A")}
          {isOwn && <StatusIcon status={message.status} />}
        </span>
      </div>
    </div>
  );
}

export default MessageDisplay;
